def main():
    return [
        len([]), len([1, 2]), len((1,)), len(""), len("héllo"), len("😀😀"), len({}), len({"a": 1}), len({"a": 1}.items()),
        list("abc"), list([1, 2]), list((3,)), list({"b": 1, "a": 2}), list(), tuple("ab"), tuple([1]), tuple(), dict([("k", 1)]),
        list(list([1, 2])),
    ]
