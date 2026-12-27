# Home Assistant

In **Settings → App settings → Plugins → Home Assistant**, open **Advanced settings**. Enter your local server URL including its port and a long-lived access token from that server. Save, then choose **Trust and turn on**. Leave PC controls enabled. Check **Discovered names** under Advanced settings. The plugin starts off.

Use a private IPv4 address, a `.local` host resolving to private IPv4, or localhost. Use HTTPS with a trusted certificate when possible. HTTP sends the token over your LAN without encryption. Kaiwa saves both fields in plain text in `data/plugins.json`. Keep that file private and out of cloud sync. The page receives only a saved flag for each field. Leave both blank to keep them or enter both to replace them. **Forget credentials** clears the pair and the saved choices. Revoke the token in Home Assistant if needed.

| Say | What happens |
| --- | --- |
| 電気消して | If two lights match, answer with the room, name or 一番 / 二番 within 30 seconds. Kaiwa remembers that choice for the same set of devices. |
| 寝室の電気つけて | Uses the entity's area, falling back to its device's area. Names and aliases work too. |
| もうちょっと暗くして | Dims the last light by 10 percentage points. |
| 暖房24度にして | Requests heat at 24 degrees. Setpoints use Celsius and are limited to 10–32 and the device limits. |
| 今、部屋何度？ | Reads a temperature sensor or falls back to the thermostat. |
| 湿度教えて | Reads a numeric sensor. |
| 扇風機つけて | Requires the exact displayed switch name in **Safe switch names**. |
| 映画シーンにして | Activates a scene with known, supported members. |
| カーテン開けて | Only covers classified as blinds, shades or curtains qualify. |
| テレビ止めて | Pauses the media player. |
| 今のなし | Asks the same worker to restore the previous state. |

Only list switches you have checked. Use unique names. Never include security equipment, entry controls or relays wired to them. The plugin excludes locks, alarms, door and garage covers, suspicious device names, groups, nested scenes and scenes without a visible member list. It relies on accurate Home Assistant metadata. Check automations triggered by your devices too. Kaiwa cannot inspect physical wiring or reverse automation side effects.

Discovery runs when enabled and on each order. No network scanning. The worker uses the [Home Assistant WebSocket API](https://developers.home-assistant.io/docs/api/websocket/) with a 750 ms deadline. Slow replies can time out after a command has reached the server. Check the device before retrying. If registry access is denied, room or alias matching may be unavailable. Undo keeps up to five changes for five minutes in the current worker. It restores reported controls such as brightness, target temperature and playback state. It cannot recover a media queue or every scene attribute and may overwrite changes made since the order.

The reusable AI menu adds one line (21 estimated tokens with Kaiwa's counter). For example, `する|plugin|home.do|寝室の電気消して` uses the same restricted parser. There is no device dump in the prompt.

Run `node test/home.cjs` for the localhost simulation and queue `test/homerun.cjs` through the project's whole-program runner for an end-to-end check.
