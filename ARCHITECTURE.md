# Architecture

```
source text -> lex -> tokens -> parse -> AST -> validate -> program
program -> buildCallGraph -> {nodes, edges}        -> layout -> render -> SVG
program -> buildFlow(fn, overrides) -> {nodes, edges} -> layout -> render -> SVG
SVG -> canvas -> PNG
```

Each stage is a plain function in a UMD module, so the same file loads in the browser (`<script>`) and in Node (`require`) for tests. There is no bundler.

- **`parser.js`**: hand-written lexer and recursive-descent parser with precedence levels `or < and < not < comparison < +/-`. The validator checks entry point, declarations and calls. Evaluation uses `null` for "unknown" so branches are only faded when a condition is certain. `globalWrites` computes which globals each function can change (transitively) so calls invalidate those values.
- **`layout.js`**: DFS finds back edges, which are reversed so the graph is acyclic; longest-path layering assigns rows; edges spanning several rows get dummy nodes; barycentre sweeps order each row; forward and backward packing passes assign x; edges become point lists. Reversed edges leave from the right side and are kept in the rightmost lane.
- **`render.js`**: emits a self-contained SVG string with inline colours, so the same string is shown on the page, saved as SVG and rasterised to PNG. Nodes carry `data-fn` for click handling.
- **`app.js`**: wires the UI. PNG export draws the SVG onto a canvas at 2-4x, capped at 12,000 px per side and 60 million pixels.
- **`ai.js`**: builds the prompt, calls the API (directly or via a proxy), validates the answer with the parser and retries once with the error message.

To add a statement: extend the lexer keywords, `parseStmt`, `validate`, `walk`, `buildCallGraph` if it affects calls, the `emit` switch in `buildFlow`, and add a node kind to `render.js`.
