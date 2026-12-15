import { parseReferenceTable } from './referenceParse';
import type { ReferenceEntry } from './referenceTypes';

/** Reads of the ship, the clock and the chat itself. Rows are the pipe-separated table parsed by `parseReferenceTable` (see that file for the columns). */
export const SHIP_ENTRIES: readonly ReferenceEntry[] = parseReferenceTable(`
# group | name | policy | scenario | intentId | engine | expects | after | replyIncludes | result | inputs
Ship and chat | status | read-only |  | check_status |  | {"kind":"status"} |  | Ship status | Ship status card: screen, location, the running activity, credits, energy, cargo, probes. | status;ship status;check status
Ship and chat | where | read-only |  | check_location |  | {"kind":"where"} |  | You are in | The system and screen you are on, or the transit leg. | where;location;check location
Ship and chat | cargo | read-only |  | check_cargo |  | {"kind":"cargo"} |  | Cargo: | What is in the hold. | cargo;inventory;check cargo;show inventory;list cargo;ls cargo;list card;ls card
Ship and chat | energy | read-only |  | check_energy |  | {"kind":"energy"} |  | Energy: | Energy now, and what the plotted route needs. | energy;fuel;check energy
Ship and chat | list energy | read-only | travelled | list_energy_log |  | {"kind":"energy_log"} |  | Recent travel energy use: | Energy now, and the five most recent warp hops that spent Energy, newest first. | list energy;ls energy;recent energy
Ship and chat | credits | read-only |  | check_credits |  | {"kind":"credits"} |  | Credits: | Your credit balance. | credits;balance;how many credits;how many credits do i have
Ship and chat | list credits | read-only | travelled | list_credits_log |  | {"kind":"credits_log"} |  | Recent movements: | The five most recent credit movements from the financial ledger, under your balance. | list credits;ls credits;recent credits;show credits
Ship and chat | codex | read-only |  | check_codex |  | {"kind":"codex"} |  | Codex: | How many elements you have discovered. | codex;check codex;list codex;ls codex
Ship and chat | expenses | read-only |  | list_expenses |  | {"kind":"expenses"} |  | Recent expenses: | Recent money out from the financial ledger, plus the pending maintenance bill. | expenses;ls expenses;list expenses;show expenses;recent expenses
Ship and chat | income | read-only |  | list_income |  | {"kind":"income"} |  | Recent income: | Recent money in from the financial ledger. | income;ls income;list income;show income;recent income
Ship and chat | finances | read-only |  | check_finances |  | {"kind":"finances"} |  | Credits: | Balance, bankruptcy limit, hourly maintenance rate, pending bill and runway. | finances;financials;maintenance;runway;show finances;ls finances;list finances;show maintenance;list maintenance;ls maintenance
Ship and chat | goals | read-only |  | check_objectives |  | {"kind":"goals"} |  | milestones unlocked | Milestones unlocked and the next goal. | goals;achievements;check goal;check goals;list goals;ls goals
Ship and chat | help | read-only |  | check_help |  | {"kind":"help"} |  | Here's what you can do | Phase-scoped help: what fits the current screen, plus the help topics. | help;help me;commands;command list;commands list;list commands;ls commands;what can i say;show examples;how do i use starbot
Ship and chat | help navigation | read-only |  | check_help |  | {"kind":"help","topic":"navigation"} |  | Navigation: | Navigation commands from the catalog: plotting, warp, chart and telemetry. | help navigation;help nav;help system
Ship and chat | help scanning & mining | read-only |  | check_help |  | {"kind":"help","topic":"scan-mine"} |  | Scanning & mining: | Scanning and mining commands: scan, orbit, land, takeoff and mine. | help mining;help scan
Ship and chat | help market | read-only |  | check_help |  | {"kind":"help","topic":"market"} |  | Market: | Market commands: port, market, buy, sell and undock. | help market;help trade
Ship and chat | help probes | read-only |  | check_help |  | {"kind":"help","topic":"probes"} |  | Probes: | Probe commands: buy and launch probes, and asking about flying ones. | help probes;help probe
Ship and chat | help contracts | read-only |  | check_help |  | {"kind":"help","topic":"contracts"} |  | Contracts: | Contract commands: listing, inspecting, accepting and turning in jobs. | help contracts;help jobs
Ship and chat | help all | read-only |  | check_help |  | {"kind":"help","topic":"all"} |  | All commands I understand: | Every command category StarBot understands, from the catalog. | help all;list all commands
Ship and chat | time | read-only |  | check_time |  | {"kind":"time"} |  | It's 3:05 PM | Your local time and time zone, from the clock of the device. | time;time now;clock;current time;what time is it;what's the time;what is the time
Ship and chat | date | read-only |  | check_date |  | {"kind":"date"} |  | Today is Friday, December 11, 2026 | Your local date and time zone, from the clock of the device. | date;today;current date;today's date;what's the date;what is the date;what day is it
Ship and chat | clear | execute-without-confirmation |  | clear_chat |  | {"kind":"clear_chat"} |  | Chat cleared. | Empties the chat and forgets what "it" and "that one" meant. The game is untouched. | clear;clear chat;clear screen;clear history;cls
Ship and chat | copy the chat | read-only |  | export_transcript |  | {"kind":"export"} | status | Copying this conversation | Copies the conversation to the clipboard. The chat reports whether it worked. | export;copy;copy this chat;copy the chat log;copy our conversation
Ship and chat | download the chat | read-only |  | download_transcript |  | {"kind":"export_file"} |  | Downloading | Downloads the conversation to a text file. | download;save;download transcript;save transcript to file;export --file
Lists | list | read-only |  | list_menu |  | {"kind":"list_menu"} |  | I can list: | Says what \`list\` can show. \`ls\` is the short form of \`list\` everywhere. | list;ls
Lists | list bodies | read-only |  | list_local_bodies |  | {"kind":"local_bodies"} |  | In Sol | The planets and moons of this system, and whether each is scanned. | what's here;what is here;what's in this system;what is in this system;what's at this system;what is at this system;list bodies;list planets;ls bodies;ls planets
Lists | list moons | read-only |  | list_moons |  | {"kind":"local_moons"} |  | moon | Only the moons of this system. | moons;list moons;ls moons
Lists | list mine | read-only | landed | check_minables_here |  | {"kind":"minables_here"} |  | minables are | What can be mined here. An unscanned body shows nothing. | what can i mine here;what can i mine;what elements can i mine here;what resources are here;what elements are here;available elements;available resources;list mine;ls mine
Lists | list probes | read-only |  | check_probes |  | {"kind":"probes"} |  | Probes: | Probes in the hold and in flight. | probes;probe inventory;probe count;probe counts;list probes;list probe;ls probes;ls probe
Lists | list contracts | read-only | board | list_contracts |  | {"kind":"contracts_available"} |  | Contracts for sale at Sol | The Job Board of the port you are at. | list contracts;ls contracts;what contracts are available here
Lists | my contracts | read-only | delivery | list_active_contracts |  | {"kind":"contracts_active"} |  | Your active contracts | The contracts you have accepted, and which are ready to turn in here. | show my contracts;what contracts do i have;my contracts;active contracts
`);
