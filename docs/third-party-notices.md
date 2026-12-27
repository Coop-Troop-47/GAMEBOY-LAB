# Third-party notices

These parts of GAMEBOY LAB belong to others and keep their own licences. The
built file carries the full licence text for everything it contains.

| Part | Owner | Licence |
| --- | --- | --- |
| React, React DOM and Scheduler | Meta Platforms, Inc. and affiliates | MIT |
| Archivo Black font | The Archivo Black Project Authors | SIL Open Font License 1.1 |
| Space Grotesk font | The Space Grotesk Project Authors | SIL Open Font License 1.1 |
| IBM Plex Mono font | IBM Corp. | SIL Open Font License 1.1 |
| Luckiest Guy font, as an outline in `app/lib/shellLettering.js` | Astigmatic | Apache License 2.0 |
| Sriracha, Mochiy Pop One, RocknRoll One and Jost fonts, as outlines in the same file | Their project authors | SIL Open Font License 1.1 |
| Sound timing, GBC palettes and ® symbol, from SameBoy | Lior Halphon | Expat, below |

The README pictures show commercial games running in the app. The games, their names
and their artwork belong to their owners, and none are included in the public version.

## SameBoy

The GBC sweep, noise and envelope timing and the scanline replay in
`app/lib/gameboy.js` follow behaviour and measurements published in
[SameBoy](https://github.com/LIJI32/SameBoy) 1.0.3. The GBC palette tables in
`firmware/palettes.inc` and the ® symbol in `firmware/registered.inc` come from
SameBoy's open-source boot ROMs. SameBoy's licence:

```text
Expat License

Copyright (c) 2015-2026 Lior Halphon

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```
