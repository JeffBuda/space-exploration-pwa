def main():
    return [
        "-".join(["a", "b", "c"]), "".join(["a", "b"]), ", ".join(("x", "y")), "-".join([]), "-".join(["only"]),
        "-".join("abc"), ",".join({"k1": 1, "k2": 2}), "+".join({"p": 1, "q": 2}.keys()), "/".join(["é", "😀"]),
        "ab".join(["1", "2", "3"]),
    ]
