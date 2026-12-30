# qwop-brain

**A neural network that runs QWOP's 100 metres in 39.13 seconds, by itself.** It looks at the runner, picks keys, and does that 30 times a second until the finish. Nothing is planned ahead, and the game is Bennett Foddy's original, unchanged.

It started as [Wesley Liao's agent](https://github.com/Wesleyliao/QWOP-RL), which runs 47.70 s in the same test. By Chuck Tanner, with code written by Claude (Anthropic's AI).

| | Clean run alone | Finishes with random key slips |
|---|---|---|
| Wesley Liao's agent, the starting point | 47.70 s | 55 of 60 |
| This brain, December 29, 2026 | **39.13 s** | 60 of 60 |

**[How it got from 47.70 to 39.13](STORY.md)**: every step, what failed, the settings and the split times.

## What this is, and what it isn't

- It **reacts live**. The brain only gets the runner's current position and speed, plus the distance to the hurdle and the finish line. It has no memory and no plan.
- It is **not the fastest QWOP run in this project**. [qwop-search](https://github.com/willardgtan/qwop-search) plans every key press ahead of time and is faster. The two are different kinds of result.
- It was timed in a **local copy of the game**, stepped one update at a time, and each race was then replayed through the game's own update function. It hasn't been run on the live web page yet.
- Times are **real seconds** on the game's own clock. The game's results screen shows that divided by 10.
- It isn't an official record and hasn't been submitted anywhere.

## Check it yourself

You need [Node](https://nodejs.org) 20 or newer, and git.

```bash
npm install
npm run setup                               # gets the game page from Wesley's repo, and a browser to run it in
npm run check -- brains/gen7-39.13.json
```

This is what it prints:

```
brains/gen7-39.13.json (chooses keys every 1 update)
  start 1: 39.13 s, official replays 4 of 4, game clock 39.13 s
    10 m splits: 6.77 3.83 3.43 3.40 3.67 4.03 3.60 3.47 3.53 3.40
  start 2: 39.13 s, official replays 4 of 4, game clock 39.13 s
    10 m splits: 6.77 3.83 3.43 3.40 3.67 4.03 3.60 3.47 3.53 3.40
  with 1 to 4 random key slips: finished 60 of 60, middle 41.37 s
```

After a reset, the game starts from one of two very slightly different states, in turn. A brain's time only counts here if it finishes from both. A replay can fall when it's run from the other start, so 2 of 4 replays is normal for some brains.

To compare every generation, run `npm run check -- brains/*.json`.

## Train it further

You also need Python with PyTorch and NumPy.

```bash
SEE=1 W=6 T=10000 TH=4 EV=8 NE=20 WARM=10 ENT=0 LR=5e-5 KLT=.01 GAM=.9983 \
  python train/ppo.py gen7-39.13 myrun 60
```

This practices for 60 minutes with 6 games at once. Brains are saved in `runs/myrun/`: `pair.json` has the fastest slower start, and `best.json` does best with key slips. Running the same command again carries on from where it stopped, and creating a file called `stop` ends it at the next check. [STORY.md](STORY.md#settings) explains the settings.

## Files

| | |
|---|---|
| `brains/` | One brain per generation, from Wesley's to the newest |
| `src/` | Exact stepping of the game, the brain's inputs and layers, and the checker |
| `train/` | The practice method (PPO) and the games it runs |
| `races/` | One planned 37.10 s race from the search, used for comparison and tests |

## Credits

- **[Wesley Liao](https://github.com/Wesleyliao/QWOP-RL)** trained the agent this grew from, and [wrote about how](https://towardsdatascience.com/achieving-human-level-performance-in-qwop-using-reinforcement-learning-and-imitation-learning-81b0a9bbac96). Every brain here descends from his, and uses his choice of inputs and layers. They're included with his permission. See [CREDITS.md](CREDITS.md).
- **Bennett Foddy** made [QWOP](https://foddy.net). The game isn't included here. Setup downloads the copy in Wesley's repo.

## License

The code and the race file are under the [MIT License](LICENSE). It covers everything here **except the `brains/` folder**: those are Wesley Liao's agent and brains trained on from it, included with his permission. Please check with Wesley before reusing them. QWOP belongs to Bennett Foddy.
