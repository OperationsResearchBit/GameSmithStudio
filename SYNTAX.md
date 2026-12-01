# Language reference

Programs are a list of **variables** and **functions**. Whitespace and line breaks don't matter; `//` starts a comment.

```
let name = expression        // top level: a global variable
fn name { statements }       // a function; fn main is required
```

## Statements

| Statement | Meaning | Drawn as |
| --- | --- | --- |
| `do ACTION_NAME` | A game event (spawn, play sound, ...) | teal parallelogram |
| `call fn_name` | Run another function | blue box with side bars |
| `let x = expr` | Declare a variable | grey box |
| `set x = expr` | Change a variable | grey box |
| `if cond { ... } else { ... }` | Branch; `else if` allowed | amber diamond |
| `while cond { ... }` | Loop | amber diamond with a "repeat" edge |
| `return` | Leave the function | joins STOP |

## Expressions

Integers, `true`, `false`, variables, `+`, `-`, `== != < <= > >=`, `and`, `or`, `not`, and brackets. There are no strings, function arguments or return values.

## Rules

- `fn main` is the entry point and must exist.
- Names are letters, digits and underscores and can't start with a digit. Keywords (`fn do call let set if else while return and or not true false`) are reserved.
- A variable must be declared with `let` before use. Names can't be declared twice. Globals are visible everywhere; locals only inside their function.
- A function must be defined to be called.

## How reachability is computed

For each flow chart the tool evaluates conditions with the starting values. If a condition is definitely true or false, the other branch is faded. If a value is unknown (for example, a global that a called function may change, or a variable changed inside a loop) both branches stay live. Use the *Starting values* panel to try other numbers.
