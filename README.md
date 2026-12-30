# qwop-brain

**A neural network that runs QWOP's 100 metres in 38.57 seconds, by itself.** Thirty times a second, it looks at the runner and picks which keys to press, until the finish. Nothing is planned ahead, and the game is Bennett Foddy's original, unchanged.


https://github.com/user-attachments/assets/3bd88023-ab3e-4e42-9803-d13aecb431c0


*Click the picture to watch the run.*

It started as [Wesley Liao's agent](https://github.com/Wesleyliao/QWOP-RL), which runs 47.70 s in the same test. By Chuck Tanner, with code written by Claude (Anthropic's AI).

| | Clean run alone | With random key slips: finished | Middle time |
|---|---|---|---|
| Wesley Liao's agent, the starting point | 47.70 s | 55 of 60 | 50.73 s |
| This brain, December 29, 2026 | **38.57 s** | 58 of 60 | 41.67 s |

**[How it got from 47.70 to 38.57](STORY.md)**: every step, what failed, the settings and the split times.

## What this is, and what it isn't

- It **reacts live**. The brain only gets the runner's current position and speed, plus the distance to the hurdle and the finish line. It has no memory and no plan.
- It is **not the fastest QWOP run in this project**. [qwop-search](https://github.com/willardgtan/qwop-search) plans every key press ahead of time and is faster. The two are different kinds of result.
- Clean runs are **the same every time**, because the game is. Its last step of training was tuned to the game's two exact starting states, so the time with key slips says more about how well it runs in general.
- It was timed in a **local copy of the game**, and each race was replayed through the game's own update function. The brain also ran live on foddy.net, twice, with the same time.
- Times are **real seconds** on the game's own clock. The game's results screen shows that divided by 10.
- It isn't an official record and hasn't been submitted anywhere.

## Check it yourself

You need [Node](https://nodejs.org) 20 or newer, and git.

```bash
npm install
npm run setup                               # gets the game page from Wesley's repo, and a browser to run it in
npm run check -- brains/natural-38.57.json
```

This is what it prints:

```
brains/natural-38.57.json (chooses keys every 1 update)
  start 1: 38.57 s, official replays 4 of 4, game clock 38.57 s
    10 m splits: 6.77 3.83 3.43 3.37 3.50 3.73 3.50 3.47 3.50 3.47
  start 2: 38.57 s, official replays 4 of 4, game clock 38.57 s
    10 m splits: 6.77 3.83 3.43 3.37 3.50 3.73 3.50 3.47 3.50 3.47
  with 1 to 4 random key slips: finished 58 of 60, middle 41.67 s
```

After a reset, the game starts from one of two very slightly different states, in turn. A brain's time only counts here if it finishes from both. A replay can fall when it's run from the other start, so 2 of 4 replays is normal for some brains.

To compare every generation, run `npm run check -- brains/*.json`.

## Watch it run

With Chrome installed, this opens the real game page and runs the brain on it twice:

```bash
node live/watch.mjs live/natural-38.57.js
```

Or open <https://foddy.net/legacy/Athletics.html>, paste [`live/natural-38.57.js`](live/natural-38.57.js) into the browser console and keep the tab visible. (As always, read a script before you paste it into a console.) `node live/make.mjs brains/<name>.json` makes a live version of any brain.

## Train it further

You also need Python with PyTorch and NumPy.

```bash
SEE=1 W=6 T=10000 TH=4 EV=8 NE=20 WARM=10 ENT=0 LR=5e-5 KLT=.01 GAM=.9983 \
  python train/ppo.py natural-38.57 myrun 60
```

This practices for 60 minutes with 6 games at once. Brains are saved in `runs/myrun/`: `pair.json` has the fastest slower start, and `best.json` does best with key slips. Running the same command again carries on from where it stopped, and creating a file called `stop` ends it at the next check. [STORY.md](STORY.md#settings) explains the settings.

## Files

| | |
|---|---|
| `brains/` | `natural-38.57.json` is the one to use. The rest are earlier generations, starting with Wesley's |
| `src/` | Exact stepping of the game, the brain's inputs and layers, and the checker |
| `live/` | Runs a brain on the real game page |
| `video/` | The 38.57 s run, recorded from a copy of the game page |
| `train/` | The practice method (PPO) and the small-changes search |
| `races/` | One planned 37.10 s race from the search, used for comparison and tests |

## Credits

- **[Wesley Liao](https://github.com/Wesleyliao/QWOP-RL)** trained the agent this grew from, and [wrote about how](https://towardsdatascience.com/achieving-human-level-performance-in-qwop-using-reinforcement-learning-and-imitation-learning-81b0a9bbac96). Every brain here descends from his, and uses his choice of inputs and layers. They're included with his permission. See [CREDITS.md](CREDITS.md).
- **Bennett Foddy** made [QWOP](https://foddy.net). The game isn't included here. Setup downloads the copy in Wesley's repo.

## License

The code and the race file are under the [MIT License](LICENSE). It covers everything here **except the `brains/` folder**: those are Wesley Liao's agent and brains trained on from it, included with his permission. Please check with Wesley before reusing them. QWOP belongs to Bennett Foddy.
