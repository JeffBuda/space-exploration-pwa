def main():
    return [bool([]), bool([0]), bool(""), bool("a"), bool(()), bool((0,)), [] or "empty", [1] or "x", "" and 1, "z" and 2, not [], not [[]]]
