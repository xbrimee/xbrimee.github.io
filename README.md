# xbrimee.github.io

My portfolio, live at [xbrimee.github.io](https://xbrimee.github.io).

Two lights, one warm and one cold, dance above black water. They are carried by a small airflow simulation that runs in the browser. They follow the scroll and the music, and the cursor can stir them.

## How it works

- `aura.js` solves the air and draws the silk in plain WebGL2, with no library.
- `page.js` picks the object that glows, its colours, the water line and the scroll.
- `music.js` plays a passage of *Cowboys and Angels* in Spotify's own player. If Spotify is out of reach, it streams the official preview of Apple or Deezer, loops it on the bar, and listens to it.
- `words.js` holds the French version.
- `index.html` holds the English text, and stays readable without WebGL.

There is nothing to install or build. To open it locally, serve the folder, for example with `npx serve`.

The site respects the system's reduced motion setting, with a button to change it.

## Credits

- Music: *Cowboys and Angels*, George Michael, preview provided courtesy of Spotify, iTunes or Deezer
- Typefaces: Special Gothic and Special Gothic Expanded One, OFL
