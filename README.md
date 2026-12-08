# Do energy budgets help neural networks forecast heat domes?

A small, pre-registered ERA5 experiment. Four regional forecast models, one of them physics-informed with a column-energy penalty and one with exact budget closure, were trained on May–September 1990–2014, selected on 2015–2019, frozen and hashed, and evaluated once on 2020–2025. Follow-up analyses look at where along the temperature distribution the constraint helps, whether it carries over to mountains, and why.

This repository holds the code, the locked specification, the 16 frozen models, every result table and figure, an interactive explorer, a draft manuscript and a plain-language article. It does not hold the ERA5 data, which are public and are re-downloaded by the scripts.

| | |
|---|---|
| **Interactive explorer** | [`index.html`](index.html): open it from disk, or serve it with GitHub Pages (instructions below) |
| **Manuscript (draft)** | [`paper/manuscript.md`](paper/manuscript.md) |
| **Plain-language article** | [`article/article.md`](article/article.md) |
| **Pre-registration** | [`study/locked_spec.md`](study/locked_spec.md): specification, amendment log, freeze and unblinding record |
| **Blind-test report** | [`study/outputs/blind_test_report.md`](study/outputs/blind_test_report.md) |

## What was found

24-hour forecasts of the daily peak 2 m temperature, low-relief plains, days at or above the local 99th percentile, May–September 2020–2025. Networks: mean ± standard deviation over five training seeds.

| Model | Peak bias (K) | Tail RMSE (K) | RMSE on record days (K) | Budget residual, cross-window 6-h steps (W m⁻²) |
|---|---|---|---|---|
| Linear dynamics baseline | −1.82 | 2.97 | 3.57 | 324 |
| Unconstrained network | −1.25 ± 0.29 | 2.55 ± 0.14 | 2.78 ± 0.24 | 160 |
| Soft-PINN (budget penalty, λ = 0.01) | −0.88 ± 0.49 | 2.45 ± 0.20 | 2.38 ± 0.31 | 88 |
| Hard-Constrained network (exact closure) | −0.95 ± 0.72 | 2.56 ± 0.12 | 2.64 ± 0.31 | 0 |

- **Hypothesis 1** (the soft energy penalty reduces peak-heat bias and tail RMSE on unseen extremes) **met its locked criterion**: tail RMSE −0.10 K (95 % interval over days −0.14 to −0.05), absolute bias −0.36 K. **It is not robust to training randomness**: lower in 3 of 5 paired seeds, seed-paired interval −0.45 to +0.25 K.
- **Hypothesis 2** (a soft penalty beats exact closure across ERA5's assimilation-window jumps) **was not supported** for 2 m temperature.
- Exact budget closure gave no benefit on extremes.
- Exploratory, after the test: the Soft-PINN advantage exists only above about the 96th percentile and **reverses over high-relief terrain** (+0.10 K at the 99th percentile; +0.21 K in alpine cells), where the constraint was never applied.
- Exploratory: in ERA5 the 24-hour change of 2 m temperature on extreme days is only weakly related to the change of column enthalpy (r = 0.16 over plains, 0.01 in alpine cells). Over alpine terrain a persistence-like baseline beats all three networks at 2 m, while the networks are better on every pressure level. The networks depend strongly on the extrapolated below-ground values on pressure levels; this makes the near-surface representation over terrain a candidate cause of their alpine deficit, not an established one.

### Read these limits before quoting any number

1. **One training pass on CPU.** No GPU was available. Each network saw the training set once (1,908 steps of batch 16) and validation loss was still falling. Rankings may change with longer training.
2. **The penalty weight is at the edge of its grid.** λ = 0.01 was the smallest of {0.01, 0.03, 0.1, 0.3, 1} and the grid was deliberately not extended.
3. **Five seeds.** The seed-to-seed spread of tail RMSE (0.12–0.20 K) is larger than the Hypothesis 1 effect.
4. **Everything after the blind test is exploratory.** The threshold sweep, the terrain analysis and the diagnostics were run on 2020–2025 after unblinding. That period is no longer blind; nothing should be tuned against it.
5. **High-relief cells were inside the networks' data loss.** They were outside the budget penalty, the projection, model selection and hypothesis evaluation only. The terrain result tests whether a constraint applied over plains carries over, not generalisation to unseen terrain.
6. **Attribution** was done for the 24-hour 2 m temperature forecast with respect to the initial state. Attribution of the networks' predicted energy flux, and of geopotential, was not done.

## Repository layout

```
index.html               interactive explorer (GitHub Pages entry point)
site/                    explorer code and data: app.js, style.css, doc.css, data/data.js
paper/                   manuscript.md, its rendered index.html, figures/
article/                 article.md and its rendered index.html
guide/                   this README rendered for the site
tools/render_docs.py     Markdown -> HTML for the four reading pages
requirements.txt         pinned Python environment
.nojekyll                tells GitHub Pages to serve the files as they are
study/
  locked_spec.md         FINAL specification, amendment log (section 13), freeze record (14),
                         exploratory addenda (15, 16), as-built dataset (appendix A)
  step0_budget_audit.py  Stage 0: ERA5 budget closure at 0.25/0.5 degrees
  step1_wb2_audit.py     Stage 1: audit of the WeatherBench 2 1.5 degree stores
  build_dataset.py       training/validation dataset (May-Sep 1979-2019), masks, budget terms
  phase1_lib.py          data access, discrete budget, projection, models, evaluation
  phase1_check.py        one-batch checks run before training
  phase1_train.py        baseline fit, architecture comparison, 35 trainings
  phase1_summary.py      validation summary and choice of the penalty weight
  phase1_verify_closure.py   post-projection budget closure of the trained Hard-Constrained networks
  regrid_arco_era5.py    ARCO-ERA5 0.25 degrees -> 1.5 degrees for 2015-2019 (gate) and 2020-2025 (test)
  blind_eval.py          freeze, hash check, evaluation of the 16 frozen models
  blind_report.py        Stage 1 gate and blind-test summary
  mountain_ood.py, mountain_report.py     threshold sweep and high-relief analysis
  interp_diag.py, interp_report.py        below-ground treatment, integrated gradients, error profiles
  build_site_data.py     writes site/data/data.js from the saved forecasts
  verify_frozen.py       checks shipped files against the freeze record (standard library only)
  smoke_test.py          loads and runs all 16 frozen models without any ERA5 data
  *.sh                   resumable drivers for the long stages
  checkpoints/           38 model files: the 16 frozen models, plus the other penalty weights
                         and the two architecture-comparison runs (204 MB)
  outputs/               result tables (CSV/JSON), logs, reports, figures, frozen_manifest.json
  data/phase1/           small derived files the models need (78 MB), see below
```

### The models

`study/checkpoints/` holds PyTorch files. The 16 frozen models are `i_linear`, `ii_unconstrained_s0..4`, `iii_soft_lam0.01_s0..4` and `iv_hard_s0..4`. The remaining 22 files are the Soft-PINN runs at the four rejected penalty weights and the two architecture-comparison runs; they are kept so the validation table can be reproduced.

`study/data/phase1/` holds what the models need besides weights. These are derived statistics and static fields, not ERA5 time series:

| File | Content |
|---|---|
| `norm.npz` | channel means and standard deviations used to normalise inputs and outputs |
| `{region}_static.npz` | grid, masks, static input fields, time and insolation features, 4.5° block operators, validation thresholds |
| `{region}_thresholds_1990_2019.npz` | per-cell 99th percentile and record of the daily peak, the test-period reference |
| `{region}_mountain.npz` | high-relief classes, 90th–99th percentile thresholds, terrain block operators |
| `{region}_trainstats.npz` | 1990–2014 mean state by hour and month (attribution baseline) and per-cell standard deviation |
| `meta.json` | grid sizes, years, count of soil-water values clipped at zero |

## Quick checks (no ERA5 data, a few minutes)

```bash
python -m venv .venv
.venv/bin/pip install -r requirements.txt          # CPU build of PyTorch; see the note in the file

python study/verify_frozen.py                      # 23 frozen files against the freeze record
.venv/bin/python study/smoke_test.py               # loads and steps all 16 frozen models
```

`verify_frozen.py` needs only the standard library. `smoke_test.py` advances a climatological mean state by one 6-hour step with every frozen model and checks that the Hard-Constrained network closes the block budget (to about 10⁻¹¹ W m⁻²). Its numbers are not forecast scores. Both were run from this packaged layout and passed.

To view the explorer locally, open `index.html` in a browser. It needs no server and no network: the data are loaded from `site/data/data.js`.

## Reproducing the study

### Environment

Python 3.13.5 on Linux, CPU only. `requirements.txt` pins the versions used:

```
numpy 2.5.5 · scipy 1.18.1 · pandas 3.1.2 · xarray 2026.12.0 · zarr 3.4.2 · numcodecs 0.17.1
dask 2026.11.0 · fsspec 2026.9.0 · gcsfs 2026.10.1 · torch 2.15.0 (CPU) · scikit-learn 1.9.1
matplotlib 3.11.2 · jax 0.12.1 · jaxlib 0.12.1 · weatherbench2 at commit 87a0abd · markdown 3.11.4
```

The driver scripts call `.venv/bin/python` from inside `study/`. Either create the environment there (`cd study && python -m venv .venv && .venv/bin/pip install -r ../requirements.txt`) or link it (`ln -s ../.venv study/.venv`).

### Data sources and what they cost

All data are read anonymously from public Google Cloud buckets. Nothing needs an account.

| Stage | Source | Transfer | On disk |
|---|---|---|---|
| Stage 0 audit | `gs://gcp-public-data-arco-era5/ar/full_37-1h-0p25deg-chunk-1.zarr-v3` | 75 GB | cache only |
| Training and validation set, 1979–2019 | WeatherBench 2 ERA5 at 1.5° (6-hourly and hourly stores) | 255 GB | 20 GB |
| Stage 1 gate, 2015–2019 regridded | ARCO-ERA5 0.25° hourly | 2.07 TB | small |
| Blind test, 2020–2025 regridded | ARCO-ERA5 0.25° hourly | 2.48 TB | small |

The ARCO-ERA5 archive stores one global field per hourly chunk, so a regional subset still transfers whole global fields; that is why the test seasons cost terabytes. WeatherBench 2 ends in January 2023, which is why all six test seasons come from ARCO-ERA5 through one regridding path (specification amendment A7).

The training memmaps built by `phase1_lib.prep()` take a further 16.5 GB.

### Order of commands

Run from inside `study/`. Every long stage is resumable: rerun the same command after an interruption.

```bash
# Stage 0 and 1: audits (optional; their outputs are in outputs/)
.venv/bin/python step0_budget_audit.py
.venv/bin/python step1_wb2_audit.py

# Dataset: data/wb2_era5_1p5deg_MJJAS_1979_2019.zarr, then quality checks
.venv/bin/python build_dataset.py

# Training memmaps (16.5 GB). force=True is needed because data/phase1/meta.json is shipped
.venv/bin/python -c "import phase1_lib as L; L.prep(force=True)"

# Phase 1: checks, then baseline, architecture comparison, 35 trainings, validation summary
.venv/bin/python phase1_check.py
./phase1_run_all.sh
.venv/bin/python phase1_verify_closure.py

# Freeze, Stage 1 gate (reads nothing after 2019), Stage 2 blind test
.venv/bin/python blind_eval.py --freeze
./blind_stage1.sh
./blind_stage2.sh

# Exploratory: thresholds and terrain
.venv/bin/python mountain_ood.py --stage prep
.venv/bin/python mountain_ood.py --stage physics
.venv/bin/python mountain_ood.py --stage eval
.venv/bin/python mountain_ood.py --stage report

# Exploratory: diagnostics
.venv/bin/python interp_diag.py --stage prep
./interp_run.sh
.venv/bin/python interp_diag.py --stage report

# Explorer data and reading pages
.venv/bin/python build_site_data.py
.venv/bin/python ../tools/render_docs.py
```

Wall time on the machine used (CPU only): dataset build 17 minutes; the 34 main trainings 200 minutes with six parallel workers; evaluation of the 16 models on 2020–2025 35 minutes with five workers. The two regridding stages are limited by download speed.

### Reproducibility notes

- **Two ways to reproduce.** *Evaluation of the frozen models*: keep `checkpoints/`, `data/phase1/*.npz` and `outputs/frozen_manifest.json`, rebuild the data, and run from `blind_stage1.sh` onward. `blind_eval.py` checks each model's hash before it runs and refuses a changed file. *A fresh study*: training skips any model whose checkpoint already exists and `--freeze` never overwrites a manifest, so to retrain, work in a copy and remove `checkpoints/`, `outputs/frozen_manifest.json` and the files in `outputs/`. A retrained model is a new model, not a reproduction of a frozen one.
- **Rebuilding the support files.** `phase1_lib.prep(force=True)` builds the memmaps and also rewrites `norm.npz` and `*_static.npz` from the dataset. `prep()` without `force` returns immediately when `data/phase1/meta.json` exists, which it does in this repository, so the first build must use `force=True`. The rewritten files should be identical to the shipped ones; this has not been tested, so run `verify_frozen.py` afterwards. If it reports a mismatch, restore the shipped files from git before evaluating the frozen models.
- **Seeds.** Each network's seed fixes its initial weights and batch order. Bit-identical retraining across machines and thread counts is not expected; agreement should be judged against the seed-to-seed spread reported above.
- **The blind test is single-shot by construction.** Evaluation outputs are never overwritten, and the test period is refused unless the Stage 1 gate file records a pass.
- **What has been re-run from this packaged layout:** the hash check, the smoke test, the rendering of the reading pages, and the explorer in headless Chromium. **What has not:** the from-scratch pipeline (downloads, training, evaluation) has not been executed again from this directory. The scripts are the ones that produced the results, moved into `study/`; all of their paths are relative to their own location.
- **Not shipped, regenerated by the scripts:** the ERA5 stores and memmaps (`data/`), the download caches (`cache/`), and the per-model forecast arrays (`outputs/phase1_runs`, `outputs/runs_*`, about 4 GB). `build_site_data.py` and the report stages need those arrays; the tables and figures they produced are in `outputs/`, and the explorer's data file is in `site/data/`.
- **Code hashes.** The freeze record also stores the hashes of five code files as they were at the freeze; `verify_frozen.py` reports that they are unchanged.

## Putting it on GitHub and GitHub Pages

The repository is about 290 MB. The largest file is `study/checkpoints/i_linear.pt` at 73 MB. GitHub accepts files up to 100 MB and prints a warning above 50 MB, so one warning on the first push is expected and harmless.

### 1. Create the repository

On github.com choose **New repository**. Give it a name (for example `heatdome-pinn`). Do **not** add a README, a `.gitignore` or a licence there; the repository must start empty.

GitHub Pages on a free account requires the repository to be **public**.

### 2. Push the files

```bash
unzip heatdome-pinn.zip
cd heatdome-pinn

git init -b main
git add .
git commit -m "Heat-dome PINN study: code, frozen models, results, explorer, manuscript"
git remote add origin https://github.com/<your-user>/<your-repo>.git
git push -u origin main
```

If the push stalls on a slow connection, raise git's buffer once and push again: `git config http.postBuffer 524288000`.

*Optional, Git LFS.* If you prefer to keep the model files out of normal git history, run this **before** `git add .`:

```bash
git lfs install
git lfs track "study/checkpoints/*.pt"
git add .gitattributes
```

GitHub Pages does not serve LFS files, which does not matter here because the explorer never loads a checkpoint. LFS storage and bandwidth are metered separately by GitHub.

### 3. Turn on GitHub Pages

1. Open the repository on github.com and go to **Settings → Pages**.
2. Under **Build and deployment**, set **Source** to **Deploy from a branch**.
3. Set **Branch** to `main` and the folder to `/ (root)`, then **Save**.
4. Wait a minute or two. The **Actions** tab shows a "pages build and deployment" run; when it is green, the site is at

   `https://<your-user>.github.io/<your-repo>/`

The empty `.nojekyll` file at the root tells Pages to publish the files unchanged, with no Jekyll build. Keep it.

### 4. Check the deployment

- The explorer loads and shows a map; no red error banner appears at the top.
- Choosing a day and clicking a grid cell fills the panel on the right.
- **Read more** at the bottom opens the manuscript, the article, the specification and this guide.

If the page is blank, hard-refresh (the data file is 2.8 MB and may be cached from an earlier attempt) and check that `site/data/data.js` is in the repository.

### 5. Updating

Edit the Markdown sources, re-render, commit and push; Pages redeploys on every push to `main`.

```bash
python tools/render_docs.py        # needs: pip install markdown
git add -A && git commit -m "Update text" && git push
```

### Before making it public

- **Add a licence.** None has been chosen; without one, others may not legally reuse the code or weights. Choose one for the code and state the terms for the model weights.
- **Add authors** to the manuscript, and a citation entry once there is something to cite.
- **Check the references** in the manuscript against the publishers' records.
- ERA5 is produced by the Copernicus Climate Change Service and its licence asks for attribution; the manuscript, the article and the site footer carry it.

## Data acknowledgement

Contains modified Copernicus Climate Change Service information (ERA5; Hersbach et al., 2020). Neither the European Commission nor ECMWF is responsible for any use made of it. The analysis-ready archives are ARCO-ERA5 (Google Research) and WeatherBench 2 (Rasp et al., 2024).
