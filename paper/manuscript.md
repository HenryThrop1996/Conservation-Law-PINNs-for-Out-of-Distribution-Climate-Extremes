# Does a column-energy constraint help neural networks forecast heat domes? A pre-registered ERA5 test over plains and mountains

*[Author names, affiliations and corresponding-author details to be added]*

**Draft manuscript.** All numbers are taken from the result files in `study/outputs/` of the accompanying repository. References should be checked against the publishers' records before submission.

---

## Abstract

Data-driven weather models tend to underpredict the hottest days, and physical constraints are often proposed as a remedy. We test that idea with a deliberately small, fully pre-registered experiment on ERA5. Four regional models forecast the 6-hourly evolution of the lower atmosphere over mid-latitude North America and Eurasia at 1.5°: a linear dynamics baseline, an unconstrained U-Net, the same network with a soft penalty on the residual of a discrete column moist-enthalpy budget (Soft-PINN), and the same network with a differentiable projection that closes that budget exactly (Hard-Constrained). Models were trained on May–September 1990–2014, selected on 2015–2019, frozen and hashed, and evaluated once on 2020–2025. On low-relief plains, for 24-hour forecasts of the daily peak 2 m temperature on days at or above the local 99th percentile, the Soft-PINN reduced tail RMSE by 0.10 K (95 % interval over days −0.14 to −0.05 K) and absolute peak bias by 0.36 K relative to the unconstrained network. This meets the locked criterion, but the gain is smaller than the spread between training seeds (lower in 3 of 5 seeds; seed-paired interval −0.45 to +0.25 K). Exact closure gave no tail benefit. A soft penalty did not outperform exact closure across ERA5's assimilation-window jumps for 2 m temperature. Exploratory analyses show that the Soft-PINN advantage exists only above about the 96th percentile and reverses over high-relief terrain, where the constraint was never applied; that in ERA5 the 24-hour change of 2 m temperature on extreme days is only weakly related to the change of column enthalpy (r = 0.16 on plains, 0.01 in alpine cells); and that over alpine terrain a persistence-like baseline beats all three networks at 2 m while the networks remain better on every pressure level. A column-energy constraint, as implementable from 6-hourly reanalysis at this resolution, has little leverage on near-surface extremes. The networks were trained for a single pass on CPU and the penalty weight lies at the edge of its search grid, so the results bound what a lightweight experiment can show rather than what constrained networks can achieve.

## 1. Introduction

Machine-learning weather models now match or exceed operational systems on many headline scores (Lam et al., 2023; Bi et al., 2023; Rasp et al., 2024), but models trained to minimise mean-squared error smooth their forecasts and are biased low on the most extreme heat. Continental heat domes — persistent mid-tropospheric ridges with subsidence, clear skies and dry soils — are the cases that matter most and the ones least represented in training data. The late-June 2021 event over western North America exceeded previous records by several kelvin (Philip et al., 2022; White et al., 2023).

A natural proposal is to constrain networks with conservation laws. Physics-informed networks add equation residuals to the loss (Raissi et al., 2019), and architectures can enforce constraints exactly (Beucler et al., 2021). For heat extremes the relevant law is the column energy budget: a column warms because energy converges into it or because net heating exceeds export (Neelin and Held, 1987). If a network must respect that budget, the argument goes, it cannot simply regress to climatology when the atmosphere is far from its training distribution.

Two practical obstacles are rarely examined. First, a reanalysis does not close its own budgets: analysis increments add or remove mass and energy, and diagnosing the budget from archived fields introduces sampling and discretisation error (Trenberth, 1991; Mayer et al., 2017). A constraint can only be as good as the budget that the training data satisfy. Second, the budget is a column integral, whereas the quantity of interest is 2 m temperature; how tightly the two are linked on extreme days, and whether the link survives over terrain where pressure levels intersect the ground, is an empirical question.

We address these with a small, tightly controlled experiment and state in advance what would count as support. The contribution is not a state-of-the-art model. It is a clean test, with a blind period, of two hypotheses:

- **H1.** Integrating column energy conservation reduces peak-heat bias and tail RMSE on unseen 2020–2025 extreme heat over low-relief mid-latitude plains, relative to an unconstrained network.
- **H2.** On 6-hour steps that contain one of ERA5's assimilation-window transitions, a network with a tuned soft penalty outperforms a network that closes the budget exactly.

We then ask, in analyses marked as exploratory, where along the temperature distribution any benefit arises, whether it carries over to mountainous terrain, and why.

## 2. Data

### 2.1 Sources

All fields are from ERA5 (Hersbach et al., 2020). The budget audit used the analysis-ready 0.25° hourly archive (ARCO-ERA5; Carver and Merose, 2023), which carries ERA5's archived column integrals. Training and validation used the WeatherBench 2 version of ERA5 conservatively regridded to 1.5° (Rasp et al., 2024): 6-hourly state from one store, and hourly surface and top-of-atmosphere fluxes and 2 m dewpoint from its hourly companion, because the 6-hourly store holds no valid radiative fluxes and its flux fields are one-hour means. The test seasons were regridded from ARCO-ERA5 with the WeatherBench 2 conservative regridder; on 2015–2019 this path reproduces the WeatherBench 2 fields to 1.2 × 10⁻⁵ of a standard deviation (RMS) and every validation score to 10⁻⁵ K.

### 2.2 Domain, mask and splits

The domain is mid-latitude North America (30–65°N, 130–60°W) and Eurasia (30–65°N, 10°W–150°E) on the 1.5° grid. The primary evaluation cells are low-relief land: at least 90 % of the cell's area, measured on the 0.25° grid with area weights, is land below 500 m with a 1° elevation standard deviation below 75 m and sub-grid orography standard deviation below 50 m. The two outermost rows and columns of each box are prescribed from ERA5 at every step and are never scored. This leaves 694 primary cells (209 in North America, 485 in Eurasia) grouped into 64 non-overlapping 4.5° blocks.

Seasons run from 1 May to 30 September at 00, 06, 12 and 18 UTC. Training used 1990–2014, validation 2015–2019 and the blind test 2020–2025. The specification, including every later amendment, is in `study/locked_spec.md`.

### 2.3 State and forcing

The state has 55 channels: temperature, specific humidity, zonal and meridional wind and pressure vertical velocity on ten levels (100, 200, 300, 400, 500, 600, 700, 850, 925, 1000 hPa), plus 2 m temperature, 2 m dewpoint, surface pressure and two soil-water layers. Net column heating is F_net = (TOA net shortwave + TOA net longwave) − (surface net shortwave + surface net longwave) − sensible − latent heat flux, with ECMWF's downward-positive convention, averaged over the six hours ending at each stamp. Fluxes are never model inputs.

## 3. Methods

### 3.1 How well does ERA5 close the budget?

Before building models we measured closure of the column moist-static-energy budget over three pre-2020 heat domes (western Russia 2010, western Europe 2019, North American plains 2012) at 0.5°, for 24-hour tendencies, in nine discretisations. The best uses ERA5's archived vertically integrated total energy and flux divergences sampled hourly, a column-mass correction (Trenberth, 1991; Mayer et al., 2017), and the enthalpy of the net surface water flux. Its grid-point residual is 80 W m⁻² RMS against a storage term of 264 W m⁻² (71 % closure), falling to 15 W m⁻² (89 %) for the regional mean. The mass correction and hourly sampling matter most: without the former the residual is 198 W m⁻², and with 6-hourly sampling 240 W m⁻². The flux form on pressure levels without a mass correction is unusable (about 3,000 W m⁻²).

The hourly residual of the regional mean is 2–22 W m⁻² in 22 hours of the day and 340–650 W m⁻² in the hours ending 10 and 22 UTC. ERA5 uses 12-hour assimilation windows beginning at 09 and 21 UTC (Hersbach et al., 2020), so we interpret these as analysis increments. Any 24-hour period contains two of them, and they bound closure at about 52–75 W m⁻² at the grid point regardless of formulation.

The archived integrals are not available at 1.5°, so the constraint used in the models is a snapshot budget (Section 3.2). With 13 levels it leaves 237, 289 and 118 W m⁻² at 1.5° for intra-window 6-hour steps (00→06, 12→18 UTC), cross-window steps (06→12, 18→00 UTC) and 24-hour periods, and 108, 176 and 64 W m⁻² at 4.5°; the archived-integral reference leaves 34, 164 and 54 W m⁻² at 1.5°. Thinning to ten levels and replacing geopotential by the hydrostatic relation costs under 10 %. Over the 1990–2014 training seasons ERA5's own residual on the 4.5° blocks is 113–154 W m⁻² within windows and 140–195 W m⁻² across them. **ERA5 therefore does not satisfy the constraint the models are asked to satisfy**, and a zero-residual target trades fidelity to ERA5 against closure. H2 was designed around that trade.

### 3.2 The discrete budget

For a step from *t* to *t* + 6 h and each column, with layer pressure thicknesses W_k clipped at surface pressure,

- storage S = (1/g) Σ_k W̄_k [h_k(t+6h) − h_k(t)] / 21600 s, with h = c_p T + L_v q and W̄ the mean thickness of the two stamps (fixed-mass form);
- dynamics A(t) = (1/g) Σ_k W_k [**V**·∇_p h + ω (∂h/∂p − R_d T_v/p)], with D = ½[A(t) + A(t+6h)];
- residual R = S + D − F_net.

Horizontal and vertical derivatives are centred. R_b denotes the cos(latitude)-weighted mean of R over the primary cells of a 4.5° block.

### 3.3 Models

**Linear dynamics baseline.** The 6-hour change of each variable is its climatological change (per cell, start hour and month) plus a coefficient α (per variable and start hour) times the anomaly of resolved horizontal advection, with adiabatic subsidence for temperature on levels. α is fitted by least squares on the training years.

**Unconstrained network.** A U-Net (Ronneberger et al., 2015) with three resolution levels, residual blocks and 0.96 million parameters maps the state, five static fields and five time and insolation features (65 channels) to the 6-hour change of the 55 state channels and to F_net for the step (an auxiliary head). A ConvNeXt-style alternative (Liu et al., 2022) was compared once on validation loss (0.4618 against 0.4567) and discarded.

**Soft-PINN.** The same network and loss, plus λ times the area-weighted mean over blocks of (R̂_b / 100 W m⁻²)², where R̂_b is the residual of the predicted step computed from the predicted state and the predicted F_net. The target is zero, not ERA5's own residual, so the penalty is never asked to fit analysis increments. λ was chosen from {0.01, 0.03, 0.1, 0.3, 1} by validation tail RMSE.

**Hard-Constrained network.** The same network followed by a projection: each block's primary cells receive one pressure-uniform temperature increment, also applied to 2 m temperature, that sets R̂_b = 0. Because R̂_b is affine in the increments, one Newton step with the exact block Jacobian closes the budget to 10⁻¹¹ W m⁻²; scaling by the storage term alone does not converge within five iterations.

The three networks share architecture, inputs, optimiser (AdamW; Loshchilov and Hutter, 2019), schedule, batch order and five seeds. Twenty-four-hour forecasts are four autoregressive steps with the lateral boundary prescribed from ERA5 for all four models.

**Compute.** No GPU was available. Each network was trained for 1,908 steps of batch 16, one pass over the training steps, on CPU. Validation loss was still decreasing when training stopped. The checkpoints were frozen as final before the test data were read.

### 3.4 Evaluation

The target is the daily peak of 2 m temperature (the maximum of the four 6-hourly values of a UTC day), verified at the hour of the observed peak. For each cell, P99 is the 99th percentile and the record is the maximum of the daily peak over the reference years (1990–2014 for validation, 1990–2019 for the test). Sample A is cell-days at or above P99; sample B is cell-days above the record. Peak bias is the mean of forecast minus ERA5; tail RMSE is the root-mean-square error.

H1 is supported if the Soft-PINN has lower tail RMSE and lower absolute peak bias than the unconstrained network on sample A at 24 hours and the 95 % interval of each paired difference excludes zero. H2 is supported if the Soft-PINN has lower RMSE than the Hard-Constrained network on cross-window 6-hour steps with the interval excluding zero; it is reported for 2 m temperature and for column moist enthalpy. Intervals come from a paired block bootstrap over calendar days with seed-mean metrics.

That bootstrap holds the trained networks fixed. We therefore also report every difference paired by training seed (a t-interval over five seeds), which was not part of the locked criterion.

### 3.5 Freeze and unblinding

After validation the penalty weight (λ = 0.01), the 16 models (one baseline and five seeds of each network) and their normalisation statistics were hashed. The evaluation code refuses to run a model whose hash differs. The test data were built only after the regridding path passed tolerances fixed in advance, and each model was evaluated once.

### 3.6 Exploratory analyses

Three sets of analyses were run after unblinding and carry no hypothesis criterion.

*Threshold sweep.* The H1 metrics for cumulative samples from the 90th to the 99th percentile.

*High-relief terrain.* The 1,419 cells that would have been primary cells if their terrain were flat, split into moderate relief (1,029) and alpine (390; cell-mean elevation ≥ 1,500 m or sub-grid orography standard deviation ≥ 200 m). These cells were inside the networks' data loss but outside the budget penalty, the projection, the choice of λ and all hypothesis evaluation. The comparison therefore tests whether a constraint applied over plains carries over, not generalisation to unseen terrain.

*Diagnostics.* (i) The inputs on pressure levels that lie below the ground were replaced, at every step, by the value at the lowest above-ground level of the column, with and without Gaussian noise at the cell's own training-period standard deviation. Because the networks were trained on ERA5's extrapolated values, this measures dependence, not what a network trained without them would do. (ii) Integrated gradients (Sundararajan et al., 2017) of the 24-hour 2 m temperature forecast with respect to the initial state, from the cell-wise climatological state of the same hour and month, for 32 start times with the most extreme cells. (iii) Temperature error on every above-ground level, the split of column-enthalpy error into temperature and moisture parts, and the regression of the 24-hour change of 2 m temperature on that of column enthalpy. (iv) An exact permutation test that re-splits the ten Soft-PINN and unconstrained seeds into two groups of five in all 252 ways. A Brier skill score (Brier, 1950) for threshold exceedance is also reported.

## 4. Results

### 4.1 Validation

On 2015–2019 the tail RMSE of the Soft-PINN rose with the penalty weight: 2.40, 2.64, 2.98, 3.68 and 3.23 K for λ = 0.01 to 1, against 2.50 K for the unconstrained network. The smallest weight was selected. The budget residual of the Soft-PINN's own forecasts fell from 159 W m⁻² (unconstrained) to 87 W m⁻² at λ = 0.01 and 68 W m⁻² at λ = 1.

### 4.2 Blind test

The test period was hotter than the reference climate: 1.74 % of cell-days reached P99 (1 % by construction), giving 11,198 cell-days in sample A and 561 above the 1990–2019 record.

**Table 1.** Twenty-four-hour forecasts of the daily peak over low-relief plains, May–September 2020–2025. Networks: mean ± standard deviation over five seeds.

| Model | Bias, ≥ P99 (K) | RMSE, ≥ P99 (K) | RMSE, records (K) | RMSE, all stamps (K) | Budget residual, cross-window (W m⁻²) |
|---|---|---|---|---|---|
| Linear baseline | −1.82 | 2.97 | 3.57 | 3.29 | 324 |
| Unconstrained | −1.25 ± 0.29 | 2.55 ± 0.14 | 2.78 ± 0.24 | 2.40 ± 0.05 | 160 |
| Soft-PINN | −0.88 ± 0.49 | 2.45 ± 0.20 | 2.38 ± 0.31 | 2.48 ± 0.04 | 88 |
| Hard-Constrained | −0.95 ± 0.72 | 2.56 ± 0.12 | 2.64 ± 0.31 | 2.44 ± 0.08 | 0 |

**H1.** The Soft-PINN's tail RMSE is 0.098 K lower than the unconstrained network's (95 % interval over days −0.144 to −0.051 K) and its absolute peak bias 0.362 K lower (−0.431 to −0.292 K). Both intervals exclude zero, so H1 meets its locked criterion. It is not robust to training randomness: tail RMSE is lower in 3 of 5 paired seeds, with a seed-paired interval of −0.445 to +0.249 K. The differences on validation were almost identical (−0.103 K and −0.373 K), so nothing degraded between validation and test.

The advantage is larger on record-breaking days (−0.40 K; lower in 4 of 5 seeds) and in the interior of the domain (−0.14 K), and it is confined to the 24-hour tail: the Soft-PINN is 0.08 K worse over all stamps and 0.11 K worse on sample A at 6 hours. Exact closure does not help: the Hard-Constrained network's tail RMSE equals the unconstrained network's (+0.018 K; −0.019 to +0.055 K).

**H2.** On cross-window 6-hour steps the Soft-PINN's 2 m temperature RMSE is 0.031 K *higher* than the Hard-Constrained network's (+0.028 to +0.034 K), so H2 is not supported for temperature. For column moist enthalpy the Soft-PINN is better (−0.153 MJ m⁻²; all five seeds), but by a similar margin on intra-window steps (−0.142 MJ m⁻²), so the advantage is not specific to assimilation jumps.

### 4.3 From hot to extreme

![Tail error by threshold over plains](figures/fig1_tail_thresholds_plains.png)

**Figure 1.** Tail RMSE, peak bias and the Soft-PINN minus unconstrained difference for cumulative thresholds over low-relief plains.

The unconstrained network's tail RMSE grows from 2.36 K for days at or above P90 to 2.55 K at P99 and 2.78 K on records. The Soft-PINN's stays near 2.40–2.45 K and is 2.38 K on records. The two cross near the 96th percentile: the Soft-PINN is 0.04 K *worse* at P90 (interval +0.02 to +0.06 K), equal at P95–P96, and better only beyond. The penalty buys accuracy on the most extreme days at a small cost on merely hot days. Every model underpredicts more as the threshold rises.

A single 0/1 forecast of threshold exceedance has positive Brier skill against climatology at P90 (about +0.27 for the networks) and negative skill beyond P96–P97 in every terrain; five seeds used as an ensemble have positive skill at every threshold.

### 4.4 Over high relief

![Soft-PINN advantage by terrain](figures/fig3_soft_pinn_advantage_by_terrain.png)

**Figure 2.** Soft-PINN minus unconstrained tail RMSE by threshold for each terrain class (orange) against the plains (grey).

**Table 2.** Tail RMSE at 24 hours on days ≥ P99 by terrain (K), and the Soft-PINN minus unconstrained difference.

| Terrain | Cells | Linear | Unconstrained | Soft-PINN | Hard-Constrained | Soft − Unc (95 % over days) |
|---|---|---|---|---|---|---|
| Low-relief plains | 694 | 2.97 | 2.55 | 2.45 | 2.56 | −0.10 (−0.14 to −0.05) |
| All high relief | 1,419 | 2.42 | 2.48 | 2.57 | 2.49 | +0.10 (+0.07 to +0.12) |
| Moderate relief | 1,029 | 2.65 | 2.40 | 2.43 | 2.42 | +0.03 (+0.01 to +0.06) |
| Alpine | 390 | 1.89 | 2.61 | 2.82 | 2.62 | +0.21 (+0.17 to +0.25) |

Over high relief the Soft-PINN is less accurate than the unconstrained network at every percentile threshold (+0.13 K at P90, +0.10 K at P99). Relative to the plains the difference shifts by +0.19 K at P99 (+0.14 to +0.24 K). In alpine cells at P90 it is worse in all five seeds. Its lower budget residual does carry over (96 against 132 W m⁻²), as does its lower 24-hour column-enthalpy error (8.58 against 8.82 MJ m⁻²); only the temperature advantage is lost. In alpine cells the linear baseline beats all three networks by at least 0.7 K.

ERA5's own residual on 4.5° blocks is smaller over high terrain in absolute terms (cross-window: 175 W m⁻² on plains, 112 W m⁻² in alpine cells) because the column holds less mass, with similar relative closure at 4.5° and poorer closure at 1.5° (36–42 % in alpine cells against 44–58 %). In alpine cells the 925 hPa level is below the surface 99 % of the time, 850 hPa 77 % and 700 hPa 15 %; on average 7.7 of the 10 levels carry mass.

### 4.5 Why

**The linear baseline is persistence, and persistence is strong over high terrain.** The baseline's coefficient on 2 m advection is 0.11–0.17, and its 24-hour forecast differs from yesterday's same-hour temperature by under 0.1 K in RMSE. Persistence scores 3.05 K over plains at P99 but 1.84 K in alpine cells. The networks score about 2.6 K in both.

![Vertical error profile](figures/fig8_vertical_error_profile.png)

**Figure 3.** Temperature bias and RMSE of the 24-hour forecast at 2 m and on above-ground pressure levels, days ≥ P99.

**The networks' alpine deficit is at 2 m only.** On every pressure level the networks beat the linear baseline in every terrain (for example 1.06 against 1.71 K at 700 hPa in alpine cells). On alpine extreme days they forecast essentially no 24-hour warming at 2 m (−0.11 to −0.17 K) where ERA5 has +1.12 K.

**The Soft-PINN moves warming toward the surface over plains, and not over mountains.** Over plains at P99 it forecasts +1.09 K of 24-hour warming into the peak against +0.73 K for the unconstrained network (ERA5: +1.97 K), reducing the bias, while being 0.12 K colder and 0.14 K less accurate at 925 hPa. In alpine cells its 2 m bias is unchanged (−1.24 against −1.22 K) and its RMSE higher. Its errors on pressure levels are slightly larger than the unconstrained network's everywhere (+0.02 to +0.15 K), so the alpine loss is not a redistribution of warming aloft; and the regression slope of 2 m change on column-mean change, 0.23 for ERA5 over plains and 0.01 in alpine cells, is negative for the networks in alpine cells, not plains-like.

**Column energy has little grip on 2 m temperature.** In ERA5 the 24-hour change of 2 m temperature on days ≥ P99 correlates with the change of column moist enthalpy at 0.16 over plains and 0.01 in alpine cells, and the models' 2 m errors are uncorrelated with their enthalpy errors (within ±0.13). Over high relief the Soft-PINN's temperature part (4.31 against 4.30 MJ m⁻²) and moisture part (6.40 against 6.41 MJ m⁻²) of the enthalpy error are no smaller than the unconstrained network's; its lower total comes from a weaker correlation between the two (0.25 against 0.33). The penalty constrains their sum, and the network satisfies it by making them compensate.

**Below-ground values matter to the networks, but do not carry the reversal.** Replacing them shifts the networks' forecasts by 1.5 K RMS over plains and 3.0–3.4 K in alpine cells and raises tail RMSE by 0.75 K and 1.1–1.7 K; adding noise raises it further. The linear baseline moves by under 0.1 K. Below-ground values receive 7–8 % of the networks' attribution over plains and 19–20 % in alpine cells. The Soft-PINN's alpine deficit is the same with and without them (+0.21 and +0.24 K).

**Attribution.** For the networks, horizontal wind carries 33–39 % of absolute attribution, temperature on levels 18–28 %, moisture 14–20 %, 2 m temperature 13–15 % and vertical velocity 8–12 %; in signed terms about half of the forecast anomaly comes from the initial 2 m temperature. The Soft-PINN and the unconstrained network differ by two percentage points or less in every group; the only consistent difference is slightly less weight on temperature aloft in the Soft-PINN. The linear baseline's attribution is 93–97 % on 2 m temperature.

**Seeds and ensembles.** Soft-PINN seeds disagree more (peak-bias spread 0.49 against 0.29 K), so averaging five removes more error (2.45 → 2.09 K against 2.55 → 2.26 K over plains at P99). Re-splitting the ten seeds in all 252 ways gives p = 0.18 for the ensemble-mean RMSE difference, 0.41 for ensemble Brier skill and 0.37 for mean member RMSE: the edge cannot be distinguished from the luck of the seed draw.

### 4.6 Two heat domes

![Attribution maps for two heat domes](figures/fig7_heat_dome_attribution_maps.png)

**Figure 4.** Share of absolute attribution per source cell for the 24-hour forecast at one target cell, and cumulative attribution by distance.

Case studies were chosen by rule: the hour with the most record-breaking cells over plains and over alpine terrain.

*Plains, 11 July 2023, 12 UTC, 57.0°N 57.0°E.* Forty-two plains cells exceeded their 1990–2019 record at this hour. The target cell reached 37.3 °C, 3.4 K above its record. The unconstrained network forecast 34.7 °C (−2.6 K) and the linear baseline 35.0 °C (−2.3 K); the Soft-PINN and Hard-Constrained networks forecast 36.2 °C (−1.1 K).

*Alpine, 29 June 2021, 00 UTC, 54.0°N 120.0°W.* This is the late-June 2021 heat dome over western North America (Philip et al., 2022; White et al., 2023); between 27 June and 3 July up to 161 evaluated cells were at or above P99 on a single day. Twenty-four alpine cells exceeded their record at this hour and the target reached 33.9 °C, 5.7 K above its record. Here all three networks were within 0.3 K (unconstrained −0.2 K, Soft-PINN +0.3 K, Hard-Constrained −0.3 K) and the linear baseline was 1.0 K too cold. One case does not contradict the alpine statistics; it shows that the networks can capture a large, dynamically forced event.

In both cases half of the networks' attribution lies within about 200–320 km of the target and 90 % within about 950–1,200 km. For the linear baseline 80–92 % is at the target cell.

## 5. Discussion

**What the evidence supports.** A soft column-energy penalty made a small, favourable difference on the hottest days over plains in a blind test, with the sign and size predicted by validation. The same evidence shows how fragile the effect is: it is within the noise of five training seeds, it is a trade against accuracy on merely hot days, and it is absent or reversed where the penalty was not applied. Exact closure was no better than no constraint. H2 failed for the variable of interest.

**Why the constraint has so little leverage.** Three findings point the same way. The budget that can be built from 6-hourly 1.5° reanalysis is not closed by the reanalysis itself to better than about 110–190 W m⁻² at 4.5°, so "conservation" here means closure of a coarse discrete budget. The quantity being constrained is weakly coupled to 2 m temperature on extreme days in ERA5 and uncoupled over high terrain. And a network can satisfy a constraint on the sum c_p T + L_v q by letting temperature and moisture errors compensate, which is what the Soft-PINN did. A constraint aimed at near-surface extremes probably has to act nearer the surface, for example on the surface energy balance or the boundary-layer heat budget, where the link to 2 m temperature is direct. We did not test this.

**Terrain.** Over alpine terrain the networks are worse than persistence at 2 m while better than the baseline on every pressure level. The diagnostics narrow the cause without establishing it. The deficit is local to the surface; the networks lean on below-ground extrapolations far more there; but removing those values does not close the gap between network variants and cannot show whether a network trained without them would do better. The representation of the near-surface layer over terrain on pressure levels is the leading candidate, and terrain-following inputs are the obvious experiment. Under-training is an alternative that these data cannot exclude.

**Limitations.**

1. *Compute.* One training pass on CPU; validation loss still falling. All networks are under-trained and their ranking may change with longer training.
2. *Penalty weight.* λ = 0.01 was the smallest value in the grid and the grid was not extended, so the Soft-PINN is not at a demonstrated optimum.
3. *Seeds.* Five seeds per network; the seed-to-seed spread of tail RMSE (0.12–0.20 K) exceeds the H1 effect. The locked interval does not include it.
4. *Exploratory analyses.* The threshold, terrain and diagnostic results were obtained after unblinding, on data that are no longer blind. High-relief cells were in the data loss.
5. *Budget.* Ten levels, 6-hourly snapshots, 4.5° blocks, no archived integrals.
6. *Scope.* Two regions, May–September, 2 m temperature at four times a day, ERA5 as truth, prescribed lateral boundaries.
7. *Attribution.* Integrated gradients with respect to the initial state only, for 32 start times weighted toward large events. Attribution of the networks' predicted F_net was not examined.

## 6. Conclusions

1. ERA5 closes its column energy budget to about 80 W m⁻² at 0.5° over 24 hours with the best available formulation, limited by analysis increments at the start of each assimilation window; the budget that can be rebuilt from 6-hourly 1.5° data is looser: about 120–130 W m⁻² over 24 hours and 240–300 W m⁻² for single 6-hour steps.
2. In a pre-registered blind test, a soft column-energy penalty reduced 24-hour tail RMSE on plains by 0.10 K and absolute peak bias by 0.36 K on days above the 99th percentile. The criterion was met; the effect is not robust across training seeds.
3. Exact budget closure gave no benefit on extremes, and a soft penalty did not beat it across assimilation jumps for 2 m temperature.
4. The benefit exists only above about the 96th percentile and reverses over high-relief terrain where the constraint was not applied.
5. Column moist enthalpy is weakly coupled to 2 m temperature on extreme days, and a network can lower its enthalpy error without improving temperature or moisture individually.
6. Over alpine terrain persistence beats under-trained networks at 2 m but not aloft.

## Data and code availability

Code, the locked specification with its amendment log, the 16 frozen models with hashes, all result tables, figures and an interactive explorer are in the accompanying repository. ERA5 is produced by the Copernicus Climate Change Service; this work contains modified Copernicus Climate Change Service information. The analysis-ready archives are public (`gs://gcp-public-data-arco-era5`, `gs://weatherbench2`).

## References

- Beucler, T., Pritchard, M., Rasp, S., Ott, J., Baldi, P., and Gentine, P. (2021). Enforcing analytic constraints in neural networks emulating physical systems. *Physical Review Letters*, 126, 098302.
- Bi, K., Xie, L., Zhang, H., Chen, X., Gu, X., and Tian, Q. (2023). Accurate medium-range global weather forecasting with 3D neural networks. *Nature*, 619, 533–538.
- Brier, G. W. (1950). Verification of forecasts expressed in terms of probability. *Monthly Weather Review*, 78, 1–3.
- Carver, R. W., and Merose, A. (2023). ARCO-ERA5: An analysis-ready cloud-optimized reanalysis dataset. 22nd Conference on Artificial Intelligence for Environmental Science, American Meteorological Society.
- Hersbach, H., et al. (2020). The ERA5 global reanalysis. *Quarterly Journal of the Royal Meteorological Society*, 146, 1999–2049.
- Lam, R., et al. (2023). Learning skillful medium-range global weather forecasting. *Science*, 382, 1416–1421.
- Liu, Z., Mao, H., Wu, C.-Y., Feichtenhofer, C., Darrell, T., and Xie, S. (2022). A ConvNet for the 2020s. *Proceedings of CVPR*, 11976–11986.
- Loshchilov, I., and Hutter, F. (2019). Decoupled weight decay regularization. *International Conference on Learning Representations*.
- Mayer, M., Haimberger, L., Edwards, J. M., and Hyder, P. (2017). Toward consistent diagnostics of the coupled atmosphere and ocean energy budgets. *Journal of Climate*, 30, 9225–9246.
- Neelin, J. D., and Held, I. M. (1987). Modeling tropical convergence based on the moist static energy budget. *Monthly Weather Review*, 115, 3–12.
- Philip, S. Y., et al. (2022). Rapid attribution analysis of the extraordinary heat wave on the Pacific coast of the US and Canada in June 2021. *Earth System Dynamics*, 13, 1689–1713.
- Raissi, M., Perdikaris, P., and Karniadakis, G. E. (2019). Physics-informed neural networks: A deep learning framework for solving forward and inverse problems involving nonlinear partial differential equations. *Journal of Computational Physics*, 378, 686–707.
- Rasp, S., et al. (2024). WeatherBench 2: A benchmark for the next generation of data-driven global weather models. *Journal of Advances in Modeling Earth Systems*, 16, e2023MS004019.
- Ronneberger, O., Fischer, P., and Brox, T. (2015). U-Net: Convolutional networks for biomedical image segmentation. *MICCAI 2015*, Lecture Notes in Computer Science 9351, 234–241.
- Sundararajan, M., Taly, A., and Yan, Q. (2017). Axiomatic attribution for deep networks. *Proceedings of the 34th International Conference on Machine Learning*, PMLR 70, 3319–3328.
- Trenberth, K. E. (1991). Climate diagnostics from global analyses: Conservation of mass in ECMWF analyses. *Journal of Climate*, 4, 707–722.
- White, R. H., et al. (2023). The unprecedented Pacific Northwest heatwave of June 2021. *Nature Communications*, 14, 727.
