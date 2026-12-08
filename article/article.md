# Can you teach a weather AI the law of energy conservation? We tried, and kept score honestly

*A plain-language companion to the study. Every number here comes from the result files in the repository; the technical version is in the [manuscript](../paper/index.html), and the maps and charts are in the [interactive explorer](../index.html).*

---

In the last days of June 2021 a mass of hot air settled over western Canada and the north-western United States and would not move. Temperatures ran several degrees above anything in the record books. Meteorologists call this a heat dome: a ridge of high pressure that parks itself over a continent, pushes air downward, clears the sky and lets the ground bake for days.

Artificial-intelligence weather models have become very good, very quickly. On an ordinary day the best of them rival the big physics-based forecasting systems. But they share a weakness. They learn from the past, and on the hottest days, the ones that have barely happened before, they tend to play it safe and forecast something cooler than what arrives.

A popular idea for fixing this is to teach the network some physics. Air cannot warm for no reason; energy has to come from somewhere. If a network were made to balance the atmosphere's energy books, perhaps it would stop hedging when the weather goes somewhere new.

We set out to test that idea on a small scale, with the rules written down before we looked at the answer.

## The experiment

We built four forecasters and gave them the same job: take the state of the lower atmosphere over North America and Eurasia and predict it six hours later, then repeat to reach 24 hours.

- **A simple baseline.** No neural network. In practice it says "tomorrow will be much like today".
- **A plain neural network.** Learns from data and nothing else.
- **A network with a gentle nudge.** The same network, but it loses points in training whenever its forecast breaks the energy budget of a column of air. This is the "physics-informed" approach.
- **A network with a hard rule.** The same network again, followed by a correction step that forces the energy budget to balance exactly, every time.

All were trained on summers from 1990 to 2014 using ERA5, the standard reconstruction of past weather produced by the European weather centre. The summers of 2015 to 2019 were used to make design choices. The summers of 2020 to 2025, which include the 2021 heat dome, were locked away.

The locking mattered. Before we opened those six summers we wrote down exactly what would count as success, froze the models, and recorded a digital fingerprint of each one so that nothing could be quietly adjusted afterwards. Then we ran the test once.

## First surprise: the books do not balance to begin with

Before building anything we checked how well the weather record itself conserves energy. It does not, quite.

ERA5 is made by blending a weather model with millions of observations. Twice a day the system takes in a fresh batch of observations and corrects itself, and each correction adds or removes a little energy that no physical process put there. In the best case we could construct, about 70 per cent of the day-to-day energy changes at a single location were accounted for. In the coarser, faster dataset that is practical for training, the mismatch was larger still.

So "obey conservation of energy" turns out to mean something weaker in practice: obey a rough version of the budget that the training data only roughly obey themselves.

## The result: a small win, with an asterisk

On the flat interior plains, on the hottest one per cent of days, the gently nudged network was better than the plain one. Its typical error for the afternoon peak fell from 2.55 to 2.45 °C, and its habit of forecasting too cool shrank from 1.25 to 0.88 °C. On days that broke the 30-year record the improvement was larger, about 0.4 °C.

That passed the test we had set in advance. But there is an asterisk, and it is a large one.

Training a neural network involves randomness, so we trained each kind five times. The five plain networks differed from one another, and so did the five nudged ones, by more than the gap between the two groups. The nudged version won in three of the five head-to-head pairings. When we shuffled the ten networks into two random teams every possible way, a gap this large turned up by chance often enough that we cannot rule out luck.

The network with the hard rule, the one that balanced the books perfectly, was no better than the plain network on hot days.

Our second prediction failed outright. We had expected the gentle nudge to cope better than the hard rule at the moments when ERA5 corrects itself. For temperature, it did not.

## Second surprise: the benefit is only at the very top

We then asked where along the scale from "hot" to "extreme" the nudge helps. On the hottest ten per cent of days the nudged network was slightly worse than the plain one. The two drew level at around the hottest four per cent, and only beyond that did the nudge pull ahead.

In other words the energy penalty did not make the network better overall. It shifted the network's errors: a little worse on merely hot days, a little better on the rare ones.

## Third surprise: mountains turn it around

The energy rule was only ever applied over flat land. So we looked at what happened over hills and mountains, where the networks had been trained on the weather but never asked to balance the budget.

There the advantage reversed. Over high terrain the nudged network was less accurate than the plain one at every level of heat, and in the highest, roughest country it was worse by about 0.2 °C.

Something else stood out. In the high mountains the simple "tomorrow will be like today" baseline beat all three neural networks at forecasting the temperature near the ground, by a wide margin. Higher in the atmosphere the order flipped and the networks were clearly better. Whatever the networks get wrong over mountains, they get it wrong near the surface.

## Why? Three clues

We ran a set of checks on the finished models, with no further training, to see what was going on inside.

**The energy of the air column is only loosely tied to the temperature where people live.** The energy budget adds up heat and moisture through the whole depth of the atmosphere. The temperature that matters to us is measured two metres above the ground. In the weather record, on extreme days, day-to-day changes in the two were only weakly related over the plains, and unrelated over mountains. A rule about the whole column has little grip on the thin layer at the bottom.

**The network found a loophole.** The budget constrains the sum of heat and moisture. The nudged network did reduce its error in that sum, but it did so without becoming more accurate in either heat or moisture on its own. Its errors in the two simply cancelled each other more often. It satisfied the letter of the rule.

**Mountains are awkward for the way the data are stored.** Weather data are usually filed by pressure level, and over a high mountain some of those levels lie below the ground. The archive fills them with made-up, extrapolated values. We found that the networks lean on those values heavily, far more over mountains than over plains: when we swapped them out, the forecasts moved by 3 °C or more in alpine areas. That makes the handling of the near-surface layer over terrain a leading suspect for the networks' trouble in the mountains.

It is only a suspect. Swapping the underground values did not change the gap between the nudged and plain networks, so it does not explain why the energy penalty backfires there, and our test cannot say whether a network trained without those values would do better. That needs a new experiment.

## Two heat domes, up close

On 11 July 2023, 42 grid cells across the plains of Eurasia broke their records in the same hour. At one point near the Urals the temperature reached 37.3 °C, 3.4 °C above the old record. The plain network forecast 34.7 °C. Both physics-constrained networks forecast 36.2 °C. This is the kind of day on which the nudge earned its small average advantage.

On 29 June 2021, at the height of the western Canada heat dome, a mountain grid cell on the border of British Columbia and Alberta reached 33.9 °C, 5.7 °C above its record. Here all three networks came within 0.3 °C, and the simple baseline was a degree too cool. Mountains are hard for these networks on average, but a large, well-organised weather system is something they can follow.

You can open both days, and 46 others, in the [explorer](../index.html) and click any grid cell to see what each model forecast and what the diagnostics say about it.

## What we would and would not claim

We would say this: adding an energy-budget penalty made a small, real-looking improvement on the most extreme days over flat land, in a test we could not have tuned to. It is the right sign and the size we predicted from earlier years.

We would not say it is established. The effect is smaller than the luck of the draw in training, it comes at a cost on ordinary hot days, it disappears where the rule was not applied, and forcing the rule exactly did nothing.

There are honest limits to our test too. We had no graphics processors, so each network got a single pass through the training data on ordinary CPUs and was still improving when we stopped. The strength of the nudge that worked best was the weakest we tried, and we chose not to go back and try weaker ones after seeing where the results were heading. The mountain and "why" analyses were done after the locked test, so they are leads to follow and not confirmed findings.

## What next

The lesson we take is about where to aim. The energy of the whole air column is a long way, physically, from the temperature at head height. A rule that acts closer to the ground, on the exchange of heat between the soil and the lowest layer of air, would be tied much more directly to the thing we are trying to forecast. And over mountains, feeding networks data on levels that follow the terrain, with no made-up values under the ground, is the obvious thing to try.

Physics can probably help machine-learning forecasts of extreme heat. Our small test suggests it matters a great deal which physics, and where it is applied.

---

*Code, the pre-registered specification, the frozen models and all result tables are in the repository. Weather data: ERA5, Copernicus Climate Change Service.*
