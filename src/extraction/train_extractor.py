"""Fine-tuning script for Stage-1 Transformer Trigger & Lifecycle Classifier (DeBERTa-v3).

Intended for GPU environments (Colab / Kaggle / local CUDA). Expects JSONL training data
with fields: `tokens` (List[str]) and `ner_tags` (List[str] in BIO format).
"""

from __future__ import annotations

import argparse
from pathlib import Path
from typing import List

LABELS: List[str] = [
    "O",
    "B-GRIEVANCE",
    "I-GRIEVANCE",
    "B-MOBILIZATION",
    "I-MOBILIZATION",
    "B-ASSEMBLY",
    "I-ASSEMBLY",
    "B-ESCALATION",
    "I-ESCALATION",
]


def train(
    train_file: str,
    val_file: str,
    model_name: str = "microsoft/deberta-v3-base",
    output_dir: str = "checkpoints/stage1_extractor",
    epochs: int = 4,
    batch_size: int = 16,
    lr: float = 3e-5,
) -> None:
    """Fine-tune a Hugging Face token-classification model for civil unrest triggers."""
    from datasets import load_dataset
    from transformers import (
        AutoModelForTokenClassification,
        AutoTokenizer,
        DataCollatorForTokenClassification,
        Trainer,
        TrainingArguments,
    )

    label2id = {label: i for i, label in enumerate(LABELS)}
    id2label = {i: label for i, label in enumerate(LABELS)}

    tokenizer = AutoTokenizer.from_pretrained(model_name)
    dataset = load_dataset("json", data_files={"train": train_file, "validation": val_file})

    def tokenize_and_align(examples):
        tokenized = tokenizer(
            examples["tokens"], truncation=True, is_split_into_words=True, max_length=256
        )
        aligned_labels = []
        for i, tags in enumerate(examples["ner_tags"]):
            word_ids = tokenized.word_ids(batch_index=i)
            prev_word_id = None
            label_ids = []
            for word_id in word_ids:
                if word_id is None:
                    label_ids.append(-100)
                elif word_id != prev_word_id:
                    label_ids.append(label2id[tags[word_id]])
                else:
                    label_ids.append(-100)
                prev_word_id = word_id
            aligned_labels.append(label_ids)
        tokenized["labels"] = aligned_labels
        return tokenized

    tokenized_ds = dataset.map(tokenize_and_align, batched=True)
    model = AutoModelForTokenClassification.from_pretrained(
        model_name, num_labels=len(LABELS), id2label=id2label, label2id=label2id
    )

    args = TrainingArguments(
        output_dir=output_dir,
        evaluation_strategy="epoch",
        save_strategy="epoch",
        learning_rate=lr,
        per_device_train_batch_size=batch_size,
        per_device_eval_batch_size=batch_size,
        num_train_epochs=epochs,
        weight_decay=0.01,
        load_best_model_at_end=True,
        logging_steps=25,
    )

    trainer = Trainer(
        model=model,
        args=args,
        train_dataset=tokenized_ds["train"],
        eval_dataset=tokenized_ds["validation"],
        tokenizer=tokenizer,
        data_collator=DataCollatorForTokenClassification(tokenizer),
    )
    trainer.train()
    Path(output_dir).mkdir(parents=True, exist_ok=True)
    trainer.save_model(output_dir)
    tokenizer.save_pretrained(output_dir)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description="Train Stage-1 Civil Unrest Event Extractor")
    parser.add_argument("--train_file", required=True)
    parser.add_argument("--val_file", required=True)
    parser.add_argument("--model_name", default="microsoft/deberta-v3-base")
    parser.add_argument("--output_dir", default="checkpoints/stage1_extractor")
    parser.add_argument("--epochs", type=int, default=4)
    args = parser.parse_args()
    train(
        train_file=args.train_file,
        val_file=args.val_file,
        model_name=args.model_name,
        output_dir=args.output_dir,
        epochs=args.epochs,
    )
