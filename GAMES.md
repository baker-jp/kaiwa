# Board games

Open the rook in the header or say 「チェスしよう」「将棋指そう」「オセロやろう」「五目並べしよう」. The first player starts at the bottom unless you choose **She starts**. Use **Games** to change games or set up another match. Close hides the panel and keeps voice play active. **Save & pause** stops game commands. Each game has one automatic save under the app's data folder in games.json.

| To play | Try saying |
| --- | --- |
| Chess | 「ポーンをイーよんに進めて」「ナイトをF3に」「E2からE4」「キャスリング」 |
| Shogi | 「七六歩」「同銀」「五五に銀を打って」「二二角成」「成らない」「右の方」 |
| Othello or Gomoku | 「D3に置いて」「エイチの八」 |
| Choose between moves | 「二番目」「左」「G1から」 or give the full move |
| Repeat, take back, resign | 「今の手は？」「待った」「投了」 |
| Pause and resume | 「保存して」「ゲーム再開」「将棋の続き」 |

Click a piece, including one in hand, then a target. For stones, click the destination. Promotions and ambiguous moves offer buttons. A suggested correction needs confirmation. Take back returns to your previous turn, even across passes. After resignation it first cancels the resignation.

## Rules and play

- Chess uses chess.js 1.4.0. Threefold repetition and the fifty-move rule are claimed automatically.
- Shogi uses standard even play with automatic entering-king declaration at 28 points for sente or 27 for gote. Fourfold repetition draws unless a player continually checks, in which case that player loses.
- Othello passes automatically and ends when neither side can play. Gomoku uses a 15 × 15 freestyle board, with five or more winning.
- Beginner chooses randomly. The other three levels use progressively more local search. Adaptive starts at Casual and changes one level per win or loss in that game. Advanced can turn off reactions. Move announcements remain on.
- The server starts games/worker.cjs on first use. It owns the positions, save file and search. The bridge sends parsed moves and receives board updates and short lines. No game prompt or model call is needed. Search uses pinned chess.js internals for fast make and undo. Check these on dependency upgrades.

Run `node test/games.cjs` and `node test/gamepanel.cjs`. Run `test/gamerun.cjs` only through the whole-program queue in AGENTS.md. It uses synthetic microphone frames, a fixed recognizer transcript, the silent voice and fake Claude.
