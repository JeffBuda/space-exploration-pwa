"""Hand-written programs in the accepted PyBot subset (S1-1, PB-040, PB-137).

Each program must be valid CPython 3.12. scripts/pybot/ast_oracle.py turns every entry into the
normal-form AST that tests/pybot/golden/ast.json commits. Add a case here, never edit one in place:
a changed golden is a language change (TESTING.md, regression policy).
"""

PROGRAMS: tuple[tuple[str, str], ...] = (
    ("empty", ""),
    ("constants", r"""x = 1
y = 1.5
z = "s"
w = True
v = None
u = False
"""),
    ("numbers", r"""a = 0
b = 00
c = 0.5
d = .5
e = 5.
f = 1e3
g = 1.5e-3
h = 2.25
"""),
    ("underscores", r"""a = 1_000
b = 1_000_000
c = 1_0.5_0e1_0
d = 0_0
"""),
    ("chained_compare", r"""if 0 < x < 10:
    y = 1
z = a <= b < c != d
"""),
    ("is_none", r"""if x is None:
    pass
if y is not None:
    pass
"""),
    ("precedence", r"""a = 1 + 2 * 3 - 4 / 5 // 6 % 7
b = 1 + 2 * (3 - 4)
c = a and b or c
"""),
    ("power", r"""a = -2 ** 2
b = 2 ** -1
c = 2 ** 3 ** 2
d = (2 ** 3) ** 2
"""),
    ("unary", r"""a = -x
b = +x
c = not x
d = not not x
e = - - 1
"""),
    ("boolean_ops", r"""a = x or y and z
b = not x
c = a and b and c
d = a or b or c
"""),
    ("comparisons", r"""a = x == y
b = x != y
c = x < y <= z > w >= v
d = x in y
e = x not in y
"""),
    ("tuples", r"""a, b = b, a
c, = d
e = (1, 2)
f = ()
g = (1,)
h = 1, 2
"""),
    ("lists_dicts", r"""a = [1, 2, 3]
b = {"k": 1, "j": [2]}
c = []
d = {}
e = [[], {}]
"""),
    ("calls_attributes", r"""ship.energy
print(len(xs), ship.cargo["Fe"])
math.sqrt(2)
a.b(c).d[e]
f()
"""),
    ("subscripts", r"""a = x[0]
b = x[i][j]
x[0] = 1
d["k"] += 1
"""),
    ("augmented", r"""x += 1
y -= 2
z *= 3
w /= 4
q //= 5
r %= 6
s **= 2
"""),
    ("if_elif_else", r"""if a:
    x = 1
elif b:
    x = 2
else:
    x = 3
"""),
    ("while_for_else", r"""while x < 3:
    x += 1
for i in range(10):
    if i == 5:
        break
    continue
for a, b in pairs:
    pass
else:
    pass
while x:
    pass
else:
    pass
"""),
    ("def_return", r"""def main():
    return None

def helper(a, b):
    return a + b

def bare():
    return
"""),
    ("def_multiline_params", r"""def f(a,
      b):
    return a
"""),
    ("imports", r"""import math
import random
from math import sqrt, floor
from pybot.v1 import trade, route_cost
import math as m
"""),
    ("star_import", r"""from pybot.v1 import *
"""),
    ("comments_and_blank_lines", r"""# top comment

x = 1  # trailing

def f():
    # inside
    return 1
"""),
    ("string_escapes", r"""a = 'single'
b = "double"
c = "esc \n \t \\ \' \""
d = 'it\'s'
e = "\x41B\101"
"""),
    ("string_unicode", r"""a = "héllo"
b = "héllo wörld"
"""),
    ("comment_unicode", r"""# é ü ✓
x = 1
"""),
    ("multiline_brackets", r"""x = [
    1,
    2,  # two
]
y = (1 +
     2)
"""),
    ("nested_blocks", r"""def f():
    if a:
        while b:
            for c in d:
                if e:
                    return c
"""),
    ("dedent_several_levels", r"""if a:
    if b:
        if c:
            x = 1
y = 2
"""),
    ("single_line_blocks", r"""if x: y = 1
while z: pass
"""),
    ("trailing_semicolon", r"""x = 1;
"""),
    ("assignment_chain", r"""a = b = 1
"""),
    ("bare_expressions", r"""f()
x
1
"hello"
"""),
    ("pass_break_continue", r"""while True:
    pass
    break
    continue
"""),
    ("strings_with_syntax", r"""a = "# not a comment"
b = "((((("
c = '[ { ]'
"""),
    ("negative_and_literals", r"""a = -1
b = -1.5
c = True and False or None
"""),
    ("parenthesised", r"""x = (1 + 2) * 3
y = ((a))
"""),
    ("deep_brackets", r"""x = [[[[[1]]]]]
y = {"a": {"b": {"c": (1,)}}}
"""),
    ("names", r"""_a1 = a_b_2
__x__ = _
Ship = Fleet2
"""),
    ("attribute_chain", r"""a = ship.system.id.name
"""),
    ("empty_arguments", r"""f([], {})
g(1, [2], (3,))
"""),
)
