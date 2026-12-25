# Focus Fade

**Notice when your focus fades.** A study timer that checks your attention with a 60-second reaction test and tells you when it's time for a break.

> ⚠️ **Not a medical tool.** Focus Fade is a study helper made for a school project. It can't diagnose anything about your health, sleep or attention.

## The problem

Students keep studying for hours after their attention has dropped, and they usually don't notice. Scientists call this slow drop the **vigilance decrement**. It can be measured with a simple reaction-time test called the **Psychomotor Vigilance Task (PVT)**.

## What it does

- **Start a study session.** Every 10 minutes (or 5 or 15) it beeps and asks you to do a **60-second reaction test**: a red dot appears at random times, and you tap or press Space as fast as you can.
- **Your first test is your baseline**: how fast you are when you're fresh.
- **Each new test is compared with your baseline.** If you're much slower or have more **lapses** (reactions of 500 ms or slower, or missed dots), it says **"Take a break"** and explains why, for example: *"You were 23% slower and missed or were slow on 3 more dots than in your first test."*
- **It learns when you usually fade** across sessions (*"You usually fade after about 38 minutes"*) and suggests a study and break rhythm (*"Try 30 minutes, then a 5-minute break"*).
- **A chart** shows every reaction time in the session, your baseline, the 500 ms lapse line and the **fade point**.
- **Saved only in your browser** (localStorage), with a **Delete my data** button. Nothing is sent anywhere. No accounts, trackers or outside AI services: the AI model runs in your browser.
- **An AI model that learns your personal fade curve** from all your past tests and **predicts** when you'll fade (*"Your reactions start slowing after about 29 minutes, and reach the break line at about 35"*). During a session it gives a forecast: *"you'll probably need a break in about 12 minutes"*.
- **About the science** page that explains it simply, with real sources.
- **Demo mode** (a test every minute) and **sample sessions** so judges can try it in a few minutes. Demo sessions aren't used for learning.
- Works on phones: tap anywhere on the test screen.

## How the maths works

| Step | What it does |
|---|---|
| Reaction time | Time from the dot appearing to your tap, in milliseconds (ms). |
| Lapse | A reaction of 500 ms or slower, or no reaction within 3 seconds. |
| False start | Tapping when there's no dot (or faster than 100 ms). Shown as "too early". |
| Middle time | The **median**: sort your reaction times and take the middle one. One very slow tap can't spoil it like it would an average. |
| Slowdown | (middle time now − baseline middle time) ÷ baseline middle time. 369 ms vs 300 ms → 0.23 → **23% slower**. |
| Extra lapses | lapses now − lapses in baseline. |
| Take a break | 15% or more slower, **or** 2 or more extra lapses. |
| Starting to fade | 8% or more slower, **or** 1 extra lapse. |
| Fade point | The minute of the first "Take a break" test in a session. |
| Usual fade time | The median of your fade points. It says "usually" once 3 sessions have faded. |
| Suggested rhythm | Study for 85% of your usual fade time, rounded down to 5 minutes (at least 10). Break: 5 minutes, or 10 if you study 45 minutes or more. 38 min → 30 min study + 5 min break. |

The cut-offs (15%, 8%, 2 lapses, 85%) were chosen for this project, not taken from a study.

## The AI part: your personal fade curve

The rules above judge one test at a time. The AI model looks at **all your sessions together** and learns your pattern.

1. **Data:** every past test becomes a dot: *minutes into the session* (x) and *% slower than that session's baseline* (y).
2. **Model:** a "hockey stick" line. Flat while you're fresh, then bending upward at the **knee**:
   - before the knee: slowdown = a
   - after the knee: slowdown = a + b × (minutes − knee)
3. **Training:** it tries every knee minute (5, 6, 7, …). For each one it finds the best a and b with **least squares** (the line with the smallest total squared distance to the dots, like linear regression). It keeps the knee with the smallest error.
4. **Prediction:** predicted fade = knee + (0.15 − a) ÷ b, which is when the line reaches 15% slower (the "Take a break" line).
5. **Honesty check:** R² = 1 − (model error ÷ flat-line error). If R² is under 0.3, there's no clear pattern, and it says so instead of guessing.

It needs at least 2 sessions and 6 tests. Demo (1-minute) sessions are ignored. It all runs in the browser; no data leaves your device.

## How to run it

It's plain HTML, CSS and JavaScript, with no build step and no libraries.

- **On your computer:** open the folder in VS Code and use the Live Server extension, or run `python3 -m http.server` inside the folder and open http://localhost:8000.
- **On GitHub Pages:** push the folder to a GitHub repository, then go to **Settings → Pages → Build and deployment**, choose **Deploy from a branch**, pick `main` and `/ (root)`, and save. Your site appears at `https://<your-username>.github.io/<repo-name>/` after a minute or two.

## Tests

Open `tests/test.html` in the browser. It checks the maths (median, lapses, the compare rules, fade point, learning, the rhythm, and the AI model: finding the knee, predicting the fade, refusing to guess on flat data) and shows **30/30 passed**.

## Files

```
index.html        the study page
about.html        About the science
css/styles.css    the look
js/model.js       the maths and the AI model (compare with baseline, fade learning, fade-curve fitting)
js/store.js       saving in the browser, Delete my data, sample sessions
js/chart.js       the reaction-time chart (SVG)
js/app.js         sessions, timer, reminders and the reaction test
tests/test.html   tests for the maths
```

## Limits (be honest with the judges)

- A 60-second test has about 10 dots, so one result can be noisy (a distraction or a bad tap changes it).
- Reaction times depend on the device and screen; comparing with your own baseline on the same device helps.
- Browsers slow down timers in background tabs, so a reminder can arrive a little late if the tab is hidden.
- The rules and the AI model haven't been checked in a scientific study.
- The AI model learns only from you, so it needs a few real sessions before its prediction means much.

## Sources

See the Sources list at the bottom of `about.html`: Mackworth (1948), Van Dongen et al. (2003), Dinges & Powell (1985), Basner, Mollicone & Dinges (2011), Basner & Dinges (2011), Ariga & Lleras (2011).

## Built with

- HTML, CSS and JavaScript (no frameworks, no backend)
- [Claude Code](https://claude.com/claude-code) by Anthropic, which I used as an AI coding assistant to help build and test the project
- GitHub Pages for hosting

## Devpost description

**Short (one line):**
Focus Fade is a study timer that uses a 60-second reaction test to notice when your attention fades, and tells you to take a break before you waste hours.

**Longer:**
Students often keep studying long after their brain has stopped taking things in, and they don't notice. Neuroscientists call this the vigilance decrement, and they measure it with a reaction-time test called the Psychomotor Vigilance Task. Focus Fade turns that test into a study tool. Every 10 minutes you do a 60-second dot test. Your first test is your baseline, and each new one is compared with it. When you're much slower or miss more dots, Focus Fade says "Take a break" and explains exactly why ("you were 23% slower and missed 3 more dots"). Over several sessions, a small machine-learning model fits your personal "fade curve" (a hockey-stick line, trained with least squares) and predicts the minute you'll fade, so it can warn you before it happens. It also suggests a study and break rhythm that fits you. A chart shows your reaction times and marks the fade point. Everything stays in your browser, with a Delete my data button. It's built with plain HTML, CSS and JavaScript, runs on GitHub Pages and works on phones. It's not a medical tool, just a smarter way to know when to stop.
