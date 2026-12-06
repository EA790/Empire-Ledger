# UI and map reference rule

**NEVER build a complex UI or a Map from scratch without first searching the web for a visual reference or using the provided URLs to confirm the visual layout. For maps, use real TopoJSON/GeoJSON data (like D3-geo) to draw real coastlines, not geometric hexagons/blobs.**

## How to apply it

1. **Before writing layout code**, find a reference for the pattern you are
   building (a real strategy game's map screen, a standard Android sheet, a
   map library's example). Note the reference in the commit message.
2. **For any map**, load real geographic data. Natural Earth, TopoJSON world
   atlases and the references at `https://tracingorigins.com/map` and
   `https://mapsofhistory.com/map` are acceptable sources. Never hand-author
   coastlines or region blobs.
3. **Verify against the reference, not against tests.** A passing test suite
   does not mean the screen looks right. Sample the rendered output (canvas
   pixels, screenshots) and compare it with the reference before calling it
   done.
4. **Report visual claims only after looking.** If a screenshot cannot be
   inspected, say so instead of implying the layout is confirmed.
