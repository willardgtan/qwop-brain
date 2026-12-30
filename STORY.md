# From 47.70 to 38.57 seconds: what was done differently

This is the account of how [Wesley Liao's agent](https://github.com/Wesleyliao/QWOP-RL) was trained on, all on December 29, 2026. Things that were measured are stated as facts. Guesses are marked as guesses and collected [at the end](#what-is-measured-and-what-is-a-guess).

## The short version

Wesley's agent already knew how to run without falling, which is the hard part. Three changes did most of the work after that:

1. **Much more exact practice.** His agent practiced on the live page in real time. Ours steps the same game physics directly, much faster than real time, with exactly the same timing on every press.
2. **A different learning method.** He used DQN, which learns what each key choice is worth. We switched to PPO, which plays whole races, then makes the choices that worked out better than expected a little more likely.
3. **Quicker reactions.** His agent chooses keys about every 0.1 s. Ours went from every 3 game updates to every 2, then every single one (1/30 s).

After that, the brain was also given a view of the hurdle and the finish line, which it never had before.

The last step was a search over small random changes to the brain. Copying our faster planned races, which sounds like the obvious shortcut, didn't make the brain a better runner. See [What didn't work](#what-didnt-work).

## What stayed the same

- The original game, its physics and its clock.
- Wesley's 71 inputs: the angle, speed and position of 12 body parts, and 11 joint angles.
- His network size: two layers of 256 and 128 units with layer normalisation.
- His 11 key choices. In training, two of them (Q+W and O+P) were switched off.
- The reward. Both pay for distance moved forward.

## What changed

| | Wesley's agent | This brain |
|---|---|---|
| How it practices | Real time in a browser, with key presses sent to the page | The game's physics stepped directly, several games at once |
| Learning method | DQN with prioritised replay | PPO |
| Lessons from others | Pretrained on recorded runs of a top human player | Starts from Wesley's agent |
| Chooses keys | About every 0.1 s | Every game update, 1/30 s |
| Inputs | 71 | 77: also the hurdle and finish line |
| A fall | Ends the race | Ends the race and costs the same as 1 m |

The left column comes from [his code](https://github.com/Wesleyliao/QWOP-RL/blob/main/main.py) and write-up.

## Step by step

All brains below were measured the same way, with `npm run check`:

- **Clean run:** the brain alone, from each of the game's two starting states.
- **Key slips:** 60 races in which 1 to 4 random key choices are forced on the brain. This shows how well it recovers. "Middle" is the median time of the races it finished.

| Generation | What was new | Clean run, both starts | Slips finished | Slips, middle |
|---|---|---|---|---|
| 1 | Wesley's agent | 47.70 / 47.73 | 55 of 60 | 50.73 |
| 2 | Taught with our fast races, then practice alone | 48.73 / 49.03 | 57 | 49.97 |
| 3 | Every move scored | 48.57 / 48.67 | 58 | 48.90 |
| 4 | PPO practice, early | 45.47 / 45.60 | 58 | 46.80 |
| 4 | PPO practice, later | 42.13 / 42.53 | 57 | 44.20 |
| 5 | Chooses keys every 2 updates | 39.90 / 39.90 | 60 | 42.87 |
| 6 | Chooses keys every update | 39.67 / 39.67 | 60 | 41.23 |
| 7 | Sees the hurdle and finish line, trained with a bug | 39.40 / 39.40 | 60 | 41.53 |
| 7 | The same, trained without the bug | 39.13 / 39.13 | 60 | 41.37 |
| 8 | Small random changes, kept only if faster | **38.57 / 38.57** | 58 | 41.67 |

In every case, the race was replayed through the game's own update function and gave the same time.

### Generation 2: lessons from our fast races

[qwop-search](https://github.com/willardgtan/qwop-search) had already planned races of about 37 to 41 s. We turned them into about 61,000 examples of "in this position, press this" and trained Wesley's agent on them.

At first that made it **fall more**. The planned keys are right only if you're exactly on the planned path, and a brain drifts off it within a few strides. Practice alone afterwards repaired the damage. The result was steadier than the original but had a slower clean run.

### Generation 3: score every move

At many moments in a race, the brain tried each of the 9 key choices, then ran on by itself for 90 updates (3 seconds). The choices that got furthest became the lesson. A new brain only replaced the old one if it won a race-off over the same slips, and then again on fresh ones.

This gave small, dependable gains. In another run, this method reached 46.53 s, the first brain here to beat Wesley's clean time. That brain isn't included.

### Generation 4: practice whole races with PPO

This is where the big gains started. In PPO, the brain runs whole races with a little randomness in its choices. A second network learns to predict how far the runner will still get. Moves that turn out better than predicted become more likely, worse ones less likely, in small steps.

Every move of every race becomes a lesson from the brain's **own** running, which is what copying couldn't provide. Clean times went from 48.57 to 45.47, 44.33, 43.80 and then 42.13 s.

### Generations 5 and 6: choose keys more often

One update is 1/30 s. Holding each choice for 3 updates was close to Wesley's 0.1 s. Going to 2 updates and practicing on took the clean run to 39.90 s. Going to 1 took it to 39.77 and then 39.67 s.

A brain only runs properly with the spacing it was trained on, so each change needs new practice.

### Generation 7: let it see the hurdle

QWOP has a hurdle at 50 m, and none of the brains so far could see it. Comparing 10 m splits showed that this was the brain's worst stretch, 0.74 s slower than a planned race.

Six inputs were added: the distance to the hurdle and to the finish line (each at two scales), and the height and angle of the top of the hurdle. The new connections started at zero, so the brain began exactly as it was before. A short round of practice took it to 39.40 s.

There was a bug in this step. The game builds a new hurdle for each race, but our code kept looking at the first one. From the second race on, the brain saw the hurdle where the first race had left it. The 39.40 s brain was trained with that bug and checked after it was fixed. With the bug it ran 39.40 s once and 41.13 s after that; with the fix it's 39.40 s every time.

On another computer, the same step produced a brain that ran 39.47 s with the bug, but 40.93 s once it was fixed. None of the brains from that run beat the one it had started from.

With the bug fixed, that computer started again from a 39.77 s generation 6 brain. About 8 minutes later it had one that ran **39.13 s** from both starts. This is the running average of the brain over recent rounds, not the newest version.

### Generation 8: small random changes

More PPO practice from the 39.13 s brain only made it slower, on every computer and with several settings. So the next step used no lessons at all:

1. Add a tiny random change to the brain's weights.
2. Run the clean race from both starts.
3. Keep the change only if the slower of the two gets faster, confirmed on a freshly loaded page.

This took the brain from 39.13 to 38.57 s within minutes. **It makes the brain better at these two exact races, not at running in general:** its middle time with key slips didn't improve (41.37 before, 41.67 after).

### Where it stopped

On December 29, 2026, more searching from the 38.57 s brain gave `natural-38.43.json`. It runs 38.43 s from both starts and finished 60 of 60 races with key slips, with a middle time of 41.60 s. Three computers reached 38.43 s with different brains. The video and the live version show the 38.57 s brain.

To carry on from there:

```bash
HOLD=1 W=4 SEC=6 SEED=1 node train/nudge.mjs natural-38.43 mine 60
HOLD=1 W=8 SEED=1 node train/nudge2.mjs natural-38.43 mine 60
```

`nudge.mjs` keeps only faster brains. `nudge2.mjs` also accepts a slightly slower one now and then, to get out of dead ends. `W` is the number of games at once, and the last number is minutes. New bests are saved in `brains/`.

This search tunes the clean run and doesn't make the brain a better runner in general. Better running, measured by the time with key slips, is still open: PPO practice stopped helping at about 41.3 s.

## 10 m splits

Seconds for each 10 m, from one start:

| Brain | 0-10 | 10-20 | 20-30 | 30-40 | 40-50 | 50-60 | 60-70 | 70-80 | 80-90 | 90-100 | Total |
|---|---|---|---|---|---|---|---|---|---|---|---|
| Gen 1, Wesley | 7.70 | 4.53 | 4.27 | 4.33 | 4.30 | 4.83 | 4.53 | 4.47 | 4.37 | 4.37 | 47.70 |
| Gen 4 | 7.10 | 4.00 | 3.87 | 3.93 | 3.73 | 4.43 | 4.03 | 3.67 | 3.80 | 3.57 | 42.13 |
| Gen 5 | 6.80 | 3.90 | 3.53 | 3.50 | 3.57 | 3.87 | 3.73 | 3.93 | 3.63 | 3.43 | 39.90 |
| Gen 6 | 6.77 | 3.83 | 3.80 | 3.57 | 3.57 | 3.87 | 3.73 | 3.53 | 3.50 | 3.50 | 39.67 |
| Gen 7, with the bug | 6.77 | 3.87 | 3.57 | 3.50 | 3.57 | 3.87 | 3.67 | 3.43 | 3.47 | 3.70 | 39.40 |
| Gen 7 | 6.77 | 3.83 | 3.43 | 3.40 | 3.67 | 4.03 | 3.60 | 3.47 | 3.53 | 3.40 | 39.13 |
| Planned race, for comparison | 6.57 | 3.77 | 3.47 | 3.43 | 3.40 | 3.40 | 3.37 | 3.30 | 3.33 | 3.07 | 37.10 |

Generation 8 runs 6.77 3.83 3.43 3.37 3.50 3.73 3.50 3.47 3.50 3.47, for 38.57 s.

Compared with Wesley's agent, the 39.13 s brain gains in every section: 0.93 s in the first 10 m and 0.63 to 1.00 s in each one after that. Compared with the planned race, it's level from 20 to 40 m and loses the most at the hurdle (0.63 s) and the finish (0.33 s).

## What didn't work

| Tried | What happened |
|---|---|
| Copying a "teacher" that looks ahead before each move | Every brain fell more or ran slower, in five tries on several computers |
| Training only on recovering in the middle of a race | Quicker over short stretches, but it often fell. Best clean run 50.33 s |
| Copying several planned races while practicing | Much slower within minutes: 50.35 against 41.56 in our slip score (lower is better) |
| Extra practice on the second half of the brain's own races | More falls |
| Bigger learning steps, or more randomness | No gain in short tests |
| More practice games than the processor could handle | Slower learning. The best number of games was below the number of processor threads |

Several of these were short tests of a few minutes, so they show what didn't help quickly, not what can never work.

### Bugs that cost time

- **The game kept running by itself.** Its drawing loop moved the runner between our steps, which spoiled practice. Turning off that loop in the hidden browser fixed it.
- **Clean times in the training log didn't match the checker.** Clean runs now get a freshly loaded page.
- **The stale hurdle** described above.

## Two tests on where the rest of the time is

Both used the 39.67 s brain.

**Handing over a race.** The planned 37.10 s race ran to a set point, then the brain took over. This is how far behind the planned race it finished, over 5 nearby handover points:

| Handover at | Seconds behind |
|---|---|
| Start | 2.57 to 8.57 |
| 20 m | 3.03 to 6.47 |
| 40 m | 2.67 |
| 45 m | 2.47 to 3.00 |
| 50 m | 1.20 to 1.33 |
| 60 m | 0.93 to 1.40 |
| 70 m | 0.70 to 1.07 |
| 80 m | 0.30 to 0.73 |
| 90 m | 0.10 to 0.33 |

Getting past the hurdle on the plan's keys saves the brain about 1.3 s. After the hurdle, it still loses about 1.2 s over the last 50 m, even though it starts from the plan's position and speed.

**Changing one choice.** At 89 moments in the race, each of the other 8 key choices was tried once, and the brain finished the race alone. Of 712 changes, 636 were slower, 13 fell, 16 made no difference and 47 were faster. The best saved 0.47 s. So no single key press explains the gap to the planned race.

## Settings

These are for the newest round of practice. Earlier rounds used similar ones.

| Setting | Name | Value |
|---|---|---|
| Games at once, moves per game per round | `W`, `T` | 6, 5,000 to 10,000 |
| Updates per key choice | `HOLD` | 1 (stored in the brain file) |
| See the hurdle and finish line | `SEE` | 1 |
| Learning rate, brain | `LR` | 0.00003 to 0.0001 |
| Learning rate, predictor | | 0.001 |
| How far ahead rewards count | `GAM` | 0.9983 per update, about 20 s |
| Advantage smoothing (GAE lambda) | | 0.95 |
| Passes over each round, clip range | | 4, 0.2 |
| Stop a round's learning early when the brain changes this much | `KLT` | 0.006 to 0.015, times 1.5 |
| Bonus for randomness | `ENT` | 0 |
| Rounds that train only the predictor first | `WARM` | 8 to 12 |
| Running average of the brain | `EMA` | 0.97 |
| Reward | | Distance forward, in tenths of a metre |
| Fall | | Costs 10, the same as 1 m, and ends the race |
| Finish | | Counted as if the runner could go on at the same pace, so a faster pace always pays more |

The running average is tested next to the newest brain at every check, and either can be saved as the best.

`DP` starts part of the practice in the second half of the planned race, and `BC` adds copying of the planned race. `BC` made the brain slower. `DP` made it slightly slower in a short test at 0.4 and is being tried at 0.15.

## What is measured and what is a guess

**Measured:** every time, split, slip count and test result above.

**Not separated:** generations 5, 6 and 7 each had a change *and* more practice. The times show that the two together helped. They don't show how much each did, because there was no equal amount of practice without the change to compare with.

**Guesses:**

- PPO beat copying because it learns from positions the brain really gets into. This fits what we saw, but no test isolated it.
- Exact timing in practice helped, compared with real-time practice in a browser. We didn't retrain in real time to compare.
- The rest of the gap to the planned race is half the hurdle and half holding top speed. The handover test points that way.

**Good to know:** clean times jump around. A tiny change in the brain can move its clean run by a second or more either way, so one fast clean run is partly luck. The time with key slips is the steadier measure. It improved from 50.73 to 41.37 s, but generations 6 and 7 are about level on it (41.23 and 41.37 s). So the gain from 39.67 to 39.13 s may be partly luck.
