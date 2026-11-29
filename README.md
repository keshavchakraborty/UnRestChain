# UnrestChain: Lifecycle-Aware Civil Unrest Event Extraction & Early Warning System

> **Dual-stage NLP & Spatiotemporal Forecasting pipeline** that extracts structured civil unrest events from noisy social media text and models event-chain sequences to forecast unrest emergence and escalation ahead of ground-truth occurrence.

---

## 1. Project Overview & Motivation

Civil unrest events—protests, marches, strikes, riots, and public demonstrations—are frequently discussed, organized, and amplified on social media platforms (Twitter/X, Reddit, Facebook) well before or during their occurrence on the ground. Early warning signals such as grievance narratives, calls to action, and location/time mentions carry significant value for **public safety planning, humanitarian response, and policy monitoring**.

However, standard Event Extraction (EE) systems fail in this domain for two core reasons:
1. **Domain & Linguistic Shift:** Existing EE models are trained on formal, well-structured corpora (news articles, government reports) and degrade sharply on informal, emotionally charged, multilingual, or deliberately vague ("algospeak") social media text.
2. **Lack of Temporal Modeling:** Most pipelines stop at single-post extraction and fail to model how a *sequence* of extracted unrest signals over time predicts the likelihood, location, or timing of escalating unrest.

**UnrestChain** addresses both gaps by treating civil unrest not as isolated posts, but as an observable **lifecycle**:

```text
Grievance Narrative  ──▶  Mobilization / Call to Action  ──▶  On-Ground Protest / Strike  ──▶  Escalation / Clash
```

---

## 2. Problem Statement & Core Objectives

### Problem Statement
Given noisy, informal social media streams and historical ground-truth event databases (ACLED / GDELT):
1. **Stage 1 (Event Extraction):** Reliably identify civil-unrest-specific **event triggers** and **structured arguments** (actor/organizer, location, time, event type, scale, escalation indicators) from informal social media text.
2. **Stage 2 (Temporal Forecasting):** Aggregate extracted events by `(region, time_window)` into event chains and train a temporal sequence model to forecast **unrest emergence** or **escalation** before it occurs.

### Project Objectives
- Build a fine-tuned transformer-based event extraction module adapted for civil unrest terminology and informal social media syntax.
- Design a geo-temporal aggregation pipeline that converts raw extracted tuples into region-level event-chain time series.
- Train and benchmark temporal sequence models against non-sequential and keyword-volume baselines.
- Evaluate forecasting performance across multiple **lead times** (e.g., 48h, 24h, 12h, 6h prior to ground-truth events).
- Deliver an explainable risk-monitoring dashboard showing *why* an alert was triggered via its underlying event chain.

---

## 3. End-to-End Pipeline & Model Flow

```mermaid
flowchart TD
    A["1. Data Ingestion<br/>(Reddit, X/Twitter Archives, Public Posts)"] --> B["2. Preprocessing & Geo-Temporal Bucketing<br/>(Noise Cleaning, NER + Gazeteer -> Region, Time Windows)"]
    GT["Ground Truth Databases<br/>(ACLED / GDELT)"] --> B

    B --> C["3. Stage-1: Transformer Event Extraction<br/>(Triggers + Arguments)"]
    C --> D["Structured Event Tuples<br/>(t, region, stage, actor, target, scale, escalation)"]

    D --> E["4. Stage-2: Event-Chain Aggregation<br/>(Per-Region Sliding Windows T-W ... T)"]
    E --> F["Temporal Sequence Model<br/>(Bi-GRU / LSTM / Temporal Transformer)"]

    F --> G["5. Unrest Emergence & Escalation Forecast<br/>P(Event in Region r within Δt)"]
    G --> H["6. Evaluation & Explainable Dashboard<br/>(Extraction F1, Lead-Time Analysis, Risk Map)"]
```

### Stage-by-Stage Breakdown

#### Step 1: Data Ingestion & Ground-Truth Alignment
- **Social Media Streams:** Historical and curated posts from Reddit (city/regional subreddits), X/Twitter academic protest datasets, and public community feeds.
- **Ground Truth (ACLED / GDELT):** Verified civil unrest records containing exact dates, coordinates/administrative regions, event types (protest, riot, strike), actors, and scale/fatalities.
- **Distant Supervision Windowing:** For a verified event at `(Region R, Date D)`, posts mentioning `R` in `[D - 72h, D + 24h]` form positive/pre-event sequences, while quiet periods `[D - 14d, D - 7d]` provide negative control sequences.

#### Step 2: Preprocessing & Geo-Temporal Bucketing
- Deduplication, bot/spam filtering, URL/mention normalization, emoji-to-text conversion, and slang handling.
- **Geoparsing:** Extract location mentions via NER and resolve them to standardized city/district regions using a gazetteer (GeoNames).
- Bucket posts into fixed time intervals (e.g., **6-hour** or **12-hour** windows) per region.

#### Step 3: Stage-1 — Transformer Event Extraction Module
- **Trigger Detection & Lifecycle Classification (BIO / Token Classification):**
  - Identifies trigger spans (*"march", "walkout", "blockade", "clash", "rally", "boycott"*) and classifies them into lifecycle stages:
    1. `GRIEVANCE` (anger, policy complaint, injustice narrative)
    2. `MOBILIZATION` (call to action, date/place coordination, recruitment)
    3. `ASSEMBLY` (active peaceful protest, strike, sit-in)
    4. `ESCALATION` (clashes, property damage, police intervention, tear gas)
- **Argument Extraction (Span / QA-style Extraction):**
  - Extracts structured attributes linked to each trigger:
    - `Actor / Organizer`: Who is calling for or participating in the event?
    - `Location`: Target venue, street, landmark, or city.
    - `Time`: Scheduled or ongoing temporal reference.
    - `Target`: Government body, institution, policy, or company.
    - `Scale`: Estimated crowd size or intensity cues (*"thousands", "citywide", "hundreds"*).
    - `Escalation Indicator`: Explicit/implicit markers of urgency, hostility, or violence.

#### Step 4: Stage-2 — Event-Chain Aggregation & Temporal Sequence Model
- For each `(region r, window t)`, aggregate extracted event tuples into a dense feature vector $x_{r,t}$:
  - Counts and proportions per lifecycle stage (`grievance`, `mobilization`, `assembly`, `escalation`).
  - Velocity & acceleration ($\Delta$ compared to $t-1$ and $t-2$).
  - Unique actor/organizer diversity and target concentration.
  - Scale mentions and average sentiment/anger intensity.
- Feed the lookback sequence $[x_{r, t-W}, \dots, x_{r, t}]$ (e.g., last 72 hours = 12 windows of 6h) into a **Temporal Sequence Model** to predict:
  - **Binary Emergence:** Will a verified unrest event occur in region $r$ within the next horizon $\Delta t$ (e.g., 12h, 24h, 48h)?
  - **Escalation Risk:** Will an ongoing peaceful assembly escalate into a violent clash/riot?

---

## 4. Structured Event Extraction Schema

Every processed post yields zero or more structured JSON event records:

```json
{
  "post_id": "reddit_abc123",
  "timestamp": "2026-10-14T09:30:00Z",
  "resolved_region": "District_X",
  "events": [
    {
      "trigger": "march",
      "lifecycle_stage": "MOBILIZATION",
      "arguments": {
        "actor_organizer": "transport workers union",
        "location": "Central Station",
        "time": "tomorrow 8 AM",
        "target": "transit authority",
        "scale": "thousands",
        "escalation_indicator": "high_urgency"
      },
      "confidence": 0.91
    }
  ]
}
```

---

## 5. Recommended Tech Stack *(Proposed — Pending Finalization)*

> **Note:** The stack below is recommended for rapid prototyping and strong performance. Final selections will be locked before implementation begins.

| Component | Recommended Options | Purpose |
| :--- | :--- | :--- |
| **Core Language & DL** | Python 3.10+, PyTorch, Hugging Face `transformers`, `datasets` | Model training, fine-tuning, and inference |
| **Stage-1 Extraction** | `DeBERTa-v3-base` / `RoBERTa-base` (or `XLM-RoBERTa` if multilingual) | Trigger BIO tagging & QA/Span argument extraction |
| **Stage-2 Temporal** | PyTorch `Bi-GRU` / `LSTM + Attention` / `Temporal Transformer` + `LightGBM` (baseline) | Sequence modeling over regional event-chain features |
| **NLP & Geoparsing** | `spaCy`, `GeoNames` / `geopy`, `emoji` | Text cleaning, entity recognition, location resolution |
| **Data & Labeling** | `pandas` / `polars`, `DuckDB`, `Label Studio` (+ LLM-assisted silver labeling) | Fast windowing, SQL joins with ACLED/GDELT, gold test annotation |
| **Experiment Tracking** | `Weights & Biases (wandb)` or `MLflow` | Logging extraction F1, forecasting PR-AUC, and lead-time curves |
| **UI / Visualization** | **React (Vite + Tailwind CSS + Recharts / Leaflet)** + **FastAPI** backend | Interactive risk map, live event-chain timeline, and real-time post analyzer |
| **Compute** | Google Colab (T4/L4), Kaggle (2x T4), or local/university GPU | Fine-tuning base transformers (~16GB VRAM) |

---

## 6. Evaluation Framework

### 1. Stage-1: Event Extraction Metrics
- **Trigger Identification & Classification:** Token/Span Precision, Recall, and F1 (macro & per-lifecycle-stage).
- **Argument Extraction:** Exact-match and token-overlap F1 per argument role (`Actor`, `Location`, `Time`, `Target`, `Scale`).

### 2. Stage-2: Unrest Prediction Metrics
- **Classification Performance:** Accuracy, Precision, Recall, F1-Score, and **PR-AUC** (crucial due to class imbalance between peaceful and unrest windows).
- **Lead-Time Analysis:** Measure Recall, Precision, and F1 at varying forecast horizons before the ACLED/GDELT event timestamp:
  - $t - 48\text{h}$, $t - 24\text{h}$, $t - 12\text{h}$, $t - 6\text{h}$.

### 3. Baselines & Ablations
- **Baseline 1 (Volume-Only):** Thresholding raw keyword/post counts per region.
- **Baseline 2 (Text-Only Sequence):** Mean-pooled BERT/RoBERTa embeddings per time window fed to LSTM (no structured event extraction).
- **Proposed (UnrestChain):** Structured Event Extraction $\rightarrow$ Temporal Sequence Model.
- **Ablation:** Measuring performance drop when removing specific arguments (e.g., `Scale` or `Mobilization` stage).

---

## 7. Planned Repository Structure

```text
UnrestChain/
├── configs/                  # Hyperparameters, model configs, region definitions
├── data/
│   ├── raw/                  # Raw social media & ACLED/GDELT dumps (gitignored)
│   ├── processed/            # Cleaned, geo-resolved, time-bucketed datasets
│   └── annotations/          # Gold test set & silver training splits
├── src/
│   ├── ingestion/            # ACLED/GDELT fetchers & social media loaders
│   ├── preprocessing/        # Text cleaning, geoparsing, time-window bucketing
│   ├── extraction/           # Stage-1 Transformer trigger & argument extractor
│   ├── forecasting/          # Stage-2 event-chain feature builder & sequence models
│   └── evaluation/           # Extraction F1, PR-AUC, lead-time analysis scripts
├── app/                      # FastAPI backend + React (Vite) interactive frontend
│   ├── backend/              # REST API serving Stage-1 & Stage-2 models
│   └── frontend/             # React interactive dashboard (Risk Map, Event Chains, Analyzer)
├── notebooks/                # Exploratory data analysis & sanity checks
├── tests/                    # Unit tests for pipeline components
├── requirements.txt
└── README.md
```

---

## 8. Implementation Roadmap

- **Phase 1 — Setup & Data Acquisition:** Finalize tech stack, register ACLED/GDELT access, collect Reddit/public social media corpora, and align ground-truth event windows.
- **Phase 2 — Annotation & Preprocessing:** Build cleaning + geoparsing pipeline; create a small human-verified gold test set (300–500 posts) + silver training set.
- **Phase 3 — Stage-1 Event Extractor:** Fine-tune transformer for civil unrest trigger detection and argument extraction; validate Extraction F1.
- **Phase 4 — Stage-2 Temporal Forecaster:** Build `(region, time_window)` event-chain aggregator; train sequence models and run lead-time + baseline comparisons.
- **Phase 5 — Dashboard & Final Delivery:** Build explainable UI, finalize documentation, and prepare presentation slides.

---

## 9. Ethical Considerations & Responsible Use

- **Privacy & Anonymization:** All social media usernames, user IDs, and personally identifiable information (PII) are stripped or hashed during ingestion.
- **Intended Use:** Strictly designed for **aggregate regional situational awareness, public safety planning, and humanitarian response**—never for individual-level tracking or profiling.
- **Bias Awareness:** Social media activity skews toward urban, digitally connected populations; model outputs should be treated as decision-support signals alongside verified ground reporting.

---

## Project Metadata

- **Course / Project Type:** NLP Capstone Project
- **Instructor:** Dr. Pratima Singh (`Pratima.singh1@bennett.edu.in`, Office: N2-WS-030)
- **Deliverables:** Source Code (GitHub), Project Report, Presentation Slides
