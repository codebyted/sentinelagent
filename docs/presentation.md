# Giving the SentinelAgent talk

The dashboard has a presentation mode: a 12-scene talk that runs full screen in the browser, with live demos that call the real gateway. A second window, the presenter view, shows the speaker notes, what the next click does and a timer. It is planned for about 17 minutes.

## Before the talk

1. From the repository root, with the virtual environment from the README's Setup active, start the server:

   ```bash
   python -m uvicorn src.api:app --port 8000
   ```

   The live demos use only the setups without the AI scanner (no protection, and the safety rules), so they answer in a fraction of a second and do not need the AI model. Scene 7 shows the AI scanner's saved results from `results/detector_metrics.csv`.

2. On the projector screen, open http://localhost:8000/#present (or choose **Presentation mode** in the dashboard's menu). Press **F** for full screen.
3. Press **P** to open the presenter view in a new window, and move that window to your laptop screen. You can also open http://localhost:8000/#presenter on the laptop and use **Open stage window**. Both windows must be in the same browser: they talk to each other inside it, with no network.
4. Check that the presenter view says **Stage window connected**. Its timer starts with the first click in either window; it can also be started, paused and reset by hand.

The stage is a fixed 16:9 canvas scaled to fit the screen, so it looks the same on any projector. A 16:9 resolution such as 1920x1080 or 1280x720 fills the screen; other shapes get dark bars.

## Keys

Most presentation clickers send one of these keys. The stage accepts all of them; the presenter view accepts the ones that move and blank the talk, so the clicker can point at either window.

| Key | Does |
|---|---|
| Page Down, Right, Down, Space, Enter | Next click |
| Page Up, Left, Up, Backspace | Previous click |
| Home, End | Start or end of the talk |
| B or . | Blank the screen. Press it again to bring the picture back; a next or previous click also brings it back, without moving on. |
| F or F5 | Full screen (stage only). Clickers send F5 for "start slideshow"; neither window reloads. |
| P | Open the presenter view (stage only) |
| Escape | Leave a text box or button, so the clicker drives the talk again (stage only; buttons in the presenter view let go by themselves) |

While you type in the **Your turn** box, the keys type text instead of moving the talk. Press Escape when you have finished.

The address bar always shows the place in the talk, such as `#present/6/2` for scene 6, second click. Typing an address jumps there, which is useful in rehearsal.

## The scenes

| # | Scene | Speaker | Live |
|---|---|---|---|
| 1 | SentinelAgent | Teddy | |
| 2 | Your assistant reads a memo for you | Teddy | |
| 3 | Watch what happens without a guard | Teddy | Runs the memo with no protection |
| 4 | Put a guard between the assistant and its tools | Teddy | |
| 5 | How the guard decides | Teddy | Runs the memo with the safety rules; the second click drops the hidden email through the rules until one stops it |
| 6 | Now with SentinelAgent | Teddy | Shows that run stopping the attack; the second click runs a second memo, whose email is held for a person |
| 7 | Can an AI spot the trick? | Benedict | |
| 8 | How we tested it | Irwine | |
| 9 | The scoreboard | Irwine | |
| 10 | What it does not do yet | Benedict | |
| 11 | Your turn | Irwine | The panel suggests a sentence; it runs with and without protection |
| 12 | Questions? | Everyone | |

Each live run happens once and is kept: stepping back and forward shows the same result. **Run it again** asks the server for a fresh one.

In scene 6 you play the security team: **Approve and send** or **Don't send**. The answer stays on the slide if you step back and forward again.

Every number on the slides comes from the result files the server reads. After re-running the experiments, reload the stage to show the new numbers.

## If something goes wrong

- **The server stops.** Each live scene says the server did not answer and offers **Try again**. Restart the server and press it. Scenes that are not live keep working, because the talk loaded its data at the start. A restart forgets held emails, so on scene 6 press **Run it again** before you approve or refuse one.
- **The presenter view says "No stage window open".** Press **Open stage window**, or reload the stage window. The stage keeps its place in the address bar.
- **The clicker does nothing.** A button or text box on the stage may have the focus: press Escape, or click an empty part of the slide.
- **Something on the screen should not be seen.** Press B to blank it.
