# Whose work is what

| File | Origin |
|---|---|
| `brains/gen1-wesley-47.70.json` | Wesley Liao's agent, `FastDQN_2hr_500000_steps`. Converted to JSON, otherwise unchanged |
| All other files in `brains/` | Trained in this project, starting from Wesley's agent |
| The 71 inputs, 11 key choices and layer sizes in `src/policy.js` | Wesley Liao's design, written again in JavaScript |
| The rest of `src/`, `train/`, `races/` | This project |
| QWOP itself | Bennett Foddy. Not included. `npm run setup` downloads the copy in Wesley's repo |

Wesley's agent comes from [QWOP-RL](https://github.com/Wesleyliao/QWOP-RL) and is included with his permission, given to Chuck Tanner in December 2026. If you want to reuse it, please credit Wesley and check with him.

The MIT License in this repo covers `src/`, `train/` and `races/`. It does not cover anything in `brains/`.
