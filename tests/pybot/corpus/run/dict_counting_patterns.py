def main():
    words = ["to", "be", "or", "not", "to", "be"]
    counts = {}
    for word in words:
        if word in counts:
            counts[word] += 1
        else:
            counts[word] = 1
    groups = {}
    for word in words:
        if len(word) not in groups:
            groups[len(word)] = []
        groups[len(word)].append(word)
    index = {}
    position = 0
    for word in words:
        index[word] = position
        position += 1
    return [dict(counts), dict(groups), dict(index)]
