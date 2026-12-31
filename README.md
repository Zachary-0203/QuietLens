<img src="public/icon/icon-192.png" width="96" alt="QuietLens icon">

# QuietLens

**An emotion-responsive reading game for children aged 8 to 10.**

![A child stands at the reading board while the word "BEWILDERED" blocks the way as a wall](docs/screenshot.png)

A child reads a story aloud, one sentence at a time. When a word stops them, a mirror helps them name the feeling, and the game then teaches the sound and meaning of the word. The feelings the child names decide how hard the next sentence is.

**[Play in the browser](https://zachary-0203.github.io/QuietLens/)** (computer with a keyboard, Chrome recommended)

## How to play

| Key | What it does |
|---|---|
| `W` `A` `S` `D` | Walk |
| `E` | Push the board, pick, or "I read it" |
| `H` | "I got stuck" |
| `P` | Call the mirror |

A microphone is optional. Without one, use `E` and `H`.

## What happens in the game

1. **Read:** the board shows one sentence, the game reads it, and then the child reads it.
2. **Name the feeling:** after each sentence the child picks "I feel good" or "I'm not sure".
3. **Scaffold:** a hard word is split into syllables, spoken, and explained.
4. **Savor:** after a good sentence, flowers bloom and the room gets brighter.
5. **Adapt:** every sentence has three wording levels. Two unsure answers in a row make the wording easier, and two good answers in a row make it harder.

## Run it on your computer

You need [Node.js](https://nodejs.org) 18 or later.

```bash
git clone https://github.com/Zachary-0203/QuietLens.git
cd QuietLens
npm install
npm run dev
```

Then open http://localhost:5173 in Chrome.

## Built with

Three.js, GSAP, Vite, and the Web Speech API. The voice clips were generated with OpenAI text-to-speech and are saved in the project, so no API key is needed to play.

## Credits

Individual work by Zecheng (Zachary) Ding, July – December 2026.
Research, game design, and prototyping.
