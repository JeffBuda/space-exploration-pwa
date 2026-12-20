from pybot import sort_by, max_by
import pybot


def negate(item):
    return 0 - item


def main():
    return [max_by([4, 9, 2], negate), pybot.min_by([4, 9, 2], negate), sort_by([5, 3], negate)]
