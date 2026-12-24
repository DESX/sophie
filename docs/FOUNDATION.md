# Foundation

What Sophie is, stated so that later work can be checked against it. A change that breaks one of these is wrong, or this file changes first.

1. **A rich web UI and a lightweight wrapper.** Sophie is a choosy aggregation of Bittle's modules: it picks them, configures them and lays them out on one page. It is sophisticated only through that choice. When Sophie needs real logic, the logic belongs in a Bittle module: Sophie asks for it in [NEEDS.md](NEEDS.md) and does not write it itself.

2. **A long chat stays instant.** A chat with 10,000 interactions opens, scrolls back and jumps anywhere with no visible delay. In numbers, on a small desktop machine in headless Chromium:
   * open: the newest turns are on screen within 1 s of loading the page;
   * scroll back: median frame under 20 ms and 99% of frames under 50 ms, while scrolling from the end to the start by wheel and by dragging the scrollbar;
   * jump: a jump to any point shows that point within 100 ms;
   * the page holds a bounded number of rows (a few hundred), whatever the length.

   `e2e/ten.mjs` checks this on Bittle's chat widget in about 15 s, the 10,000 turns written first by `e2e/gen` in under 2 s.

3. **Messaging is Bittle's.** Messages to the chat window go through Bittle's opt-in messaging module, which Sophie switches on: every reply of the model opens with the start call, which carries the message.

4. **The conversation is plain text to the agent.** From any script, the agent can query the conversation as plain text and pipe it to grep; above all the user's own messages.

5. **Credentials pass through, never stay.** A credential typed into Sophie goes through Bittle's credential module. The model never sees it and Sophie never records it.

6. **Small.** Sophie's own code has a budget: 600 lines of Go and 650 of JavaScript, CSS and HTML, tests and the e2e tools not counted (now 317 of Go and 126 of JavaScript, CSS and HTML, on Bittle `4455c0d`). Growing past it means something should move down into Bittle.
