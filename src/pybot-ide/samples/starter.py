# Custom AutoPylot Script (PyBot v1 API)
# Scans the current system and its bodies, resolving any interrupts first.
from pybot.v1 import flight, notes


def survey_or_hold():
    # Survey the current star system if anything remains unscanned.
    action = flight.survey()
    if action is not None:
        notes.write("_status", "Surveying current system")
        notes.write("_holding", False)
        return action
    # Otherwise hold position until the player updates this script.
    notes.write("_status", "Holding")
    notes.write("_holding", True)
    return None


def main():
    # Handle active interrupts before running custom orders.
    return flight.first_action([flight.handle_interrupts, survey_or_hold])
