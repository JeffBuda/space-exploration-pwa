def main():
    word = "héllo wörld"
    emoji = "a😀b"
    return [
        word[0], word[1], word[-1], word[-11],
        len(word), len(emoji), len(""), emoji[1], emoji[-1], emoji[2],
        "abc" + "def", "ab" * 3, 3 * "ab", "ab" * 0, "ab" * -2, "" * 5, "x" * True,
        "b" in "abc", "bc" in "abc", "" in "abc", "d" in "abc", "😀" in emoji, "ab" not in "abc",
        "apple" < "banana", "a" < "ab", "ab" < "a", "B" < "a", "😀" > "￿", "😀" < "", "a" == "a",
    ]
