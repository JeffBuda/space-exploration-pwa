"""Programs in the accepted PyBot subset that exercise scope (S1-2, LANGUAGE.md section 4).

Each program must be valid CPython 3.12 and pass Check, so its local and global names can be compared with
CPython's symtable. scripts/pybot/symtable_oracle.py turns every entry into the committed golden
tests/pybot/golden/symtable.json.
"""

PROGRAMS: tuple[tuple[str, str], ...] = (
    ("empty_main", r"""def main():
    return None
"""),
    ("constant_read_in_function", r"""LIMIT = 5
def main():
    return LIMIT
"""),
    ("local_shadows_module_name", r"""X = 1
def main():
    X = 2
    return X
"""),
    ("read_before_assign_is_local", r"""X = 1
def main():
    total = X + 1
    print(X)
    X = 2
    return total
"""),
    ("augmented_assignment_binds_local", r"""def main():
    total += 1
    return total
"""),
    ("augmented_assignment_after_global_read", r"""BASE = 3
def main():
    count = BASE
    count += 1
    return count
"""),
    ("for_target_is_local", r"""from pybot.state import ship
def main():
    for item in ship.cargo:
        pass
    return item
"""),
    ("tuple_unpacking_binds_locals", r"""def main():
    a, b = 1, 2
    a, b = b, a
    return [a, b]
"""),
    ("parameters_are_locals", r"""def helper(a, b):
    return a + b
def main():
    return helper(1, 2)
"""),
    ("subscript_store_does_not_bind", r"""CACHE = {}
def main():
    CACHE["k"] = 1
    return CACHE["k"]
"""),
    ("builtins_are_globals", r"""from pybot.state import ship
def main():
    return len(ship.cargo) + abs(-1)
"""),
    ("function_defined_later_is_global", r"""def main():
    return helper()
def helper():
    return 1
"""),
    ("nested_branches_bind_locals", r"""from pybot.state import ship
def main():
    if ship.energy > 0:
        found = 1
    else:
        found = 0
    while found < 3:
        found += 1
    return found
"""),
    ("explicit_helper_import_is_global", r"""from pybot import trade_step
def main():
    return trade_step("Fe")
"""),
    ("explicit_module_import", r"""import math
def main():
    return math.floor(2.5)
"""),
    ("from_import_binds_module_names", r"""from math import sqrt, floor
def main():
    return sqrt(floor(4.0))
"""),
    ("local_name_same_as_function", r"""def helper():
    return 1
def main():
    helper = 2
    return helper
"""),
    ("recursion_reads_its_own_name", r"""def fact(n):
    if n <= 1:
        return 1
    return n * fact(n - 1)
def main():
    return fact(5)
"""),
    ("loop_variable_then_reassigned", r"""def main():
    for i in range(3):
        pass
    i = 9
    return i
"""),
    ("chained_comparison_locals", r"""def main():
    x = 3
    return 0 < x < 10
"""),
    ("break_and_continue", r"""def main():
    total = 0
    for n in range(10):
        if n == 5:
            break
        if n % 2:
            continue
        total += n
    return total
"""),
    ("module_name_and_local_in_other_function", r"""t = 0
def first():
    t = 1
    return t
def second():
    return t
def main():
    return None
"""),
    ("module_import_attribute_is_global", r"""import random
def main():
    return random.randint(1, 6)
"""),
    ("pass_only_function", r"""def main():
    pass
"""),
    ("constant_tuple_at_top_level", r"""A, B = 1, 2
def main():
    return A + B
"""),
    ("return_without_value", r"""def main():
    return
"""),
    ("while_reads_module_constant", r"""LIMIT = 3
def main():
    n = 0
    while n < LIMIT:
        n += 1
    return n
"""),
    ("helper_reads_parameter_and_global", r"""SCALE = 2
def scale(value):
    return value * SCALE
def main():
    return scale(4)
"""),
    ("dict_literal_values_are_loads", r"""from pybot.state import ship, clock
def main():
    prices = {"Fe": ship.energy, "Cu": clock.elapsed_seconds}
    return prices
"""),
)
