import { parseReferenceTable } from './referenceParse';
import type { ReferenceEntry } from './referenceTypes';

/** Probe drill-downs, contracts, system inspection and the questions StarBot answers. Rows are the pipe-separated table parsed by `parseReferenceTable` (see that file for the columns). */
export const INFO_ENTRIES: readonly ReferenceEntry[] = parseReferenceTable(`
# group | name | policy | scenario | intentId | engine | expects | after | replyIncludes | result | inputs
Probes | probe status | read-only | flying | probe_status_one |  | {"kind":"probe_detail","index":1,"aspect":"status"} |  | Probe 1 | Where one flying probe is and what it is doing. | status of probe 1;probe 1 status
Probes | probe findings | read-only | flying | probe_findings |  | {"kind":"probe_detail","index":1,"aspect":"findings"} |  | robe | What one probe has found. | what has probe 1 found;what did probe 1 find
Probes | probe route | read-only | flying | probe_route |  | {"kind":"probe_detail","index":1,"aspect":"route"} |  | robe | Where one probe has been. | where has probe 1 been;where did probe 1 go
Probes | probe range | read-only | flying | probe_range |  | {"kind":"probe_detail","index":1,"aspect":"range"} |  | robe | How much range one probe has left. | how much fuel does probe 1 have left;how much range does probe 1 have left
Contracts | sort contracts | read-only | board |  |  | {"kind":"contracts_available","sort":{"key":"payout"}} |  | Contracts for sale at Sol | The Job Board, ordered by payout, deposit, hops or deadline. | sort contracts by payout
Contracts | find contracts | read-only | board |  |  | {"kind":"contracts_available","filter":{"destinationSystemId":"kepler-186"}} |  | Contracts for sale at Sol | The Job Board filtered by destination, element, payout or deadline. | find contracts to Kepler-186
Contracts | inspect a contract | read-only | board | inspect_contract |  | {"kind":"contract_info"} |  | #1 | One contract of the Job Board by its number: passenger, route, pay and deposit. | inspect contract 1;tell me about contract 1
Contracts | accept a contract | requires-confirmation | board | accept_contract | ACCEPT_CONTRACT | {"kind":"contract_accept"} |  | Proceed? | Takes the contract and pays its deposit. \`buy\` and \`take\` mean the same here. | accept contract 1;buy contract 1;take contract 1
Contracts | turn in a contract | execute-without-confirmation | delivery | complete_contract | COMPLETE_CONTRACT | {"kind":"contract_complete"} |  | Turned in | Delivers it at its destination and collects the pay and deposit. | complete contract 1;complete delivery;turn in contract 1
Contracts | can I accept a contract | read-only | board | check_contract_accept |  | {"kind":"contract_accept_check"} |  | can accept | Says whether the contract can be accepted now. Accepts nothing. | can i accept contract 1
Contracts | can I turn in a contract | read-only | delivery | check_contract_complete |  | {"kind":"contract_complete_check"} |  | ready to turn in | Says whether a contract is ready to turn in here. Turns in nothing. | can i complete my contract here
Inspection | planets of a system | read-only |  | inspect_planets |  | {"kind":"inspect","aspect":"planets","systemId":"sol"} |  | Sol has 2 bodies | How many bodies a charted system has. Unscanned details stay hidden. | what planets are here;what bodies are here;what planets are in Sol;what planets are at Sol
Inspection | space base | read-only |  | inspect_base |  | {"kind":"inspect","aspect":"base","systemId":"sol"} |  | Sol has a space base | Whether the system has a space base. | is there a space base here;is there a space base at Sol;is there a base at Sol
Inspection | contracts of a system | read-only | board | inspect_contracts |  | {"kind":"inspect","aspect":"contracts","systemId":"kepler-186"} |  | jobs posted at Kepler-186 | How many jobs a visited system has posted. | what contracts are available at Kepler-186
Inspection | market of a system | read-only |  | inspect_market |  | {"kind":"inspect","aspect":"market","systemId":"sol"} |  | Sol's market quotes | How many elements the port of a visited system quotes. | what elements are for sale;what elements are for sale here;what elements are for sale at Sol
Inspection | inspect a body | read-only |  | inspect_body |  | {"kind":"body_info","bodyId":"sol-earth"} |  | Earth | A planet or moon: its kind and, once scanned, its safety and minables. | inspect Earth;info on Earth;tell me about Earth
Questions and advice | who are you | read-only |  |  |  | {"kind":"identity"} |  | I'm StarBot | StarBot introduces itself. | who are you;what are you;what's your name
Questions and advice | how do I win | read-only |  |  |  | {"kind":"win"} |  | Win by | The win condition and how far along you are. | how do i win;win conditions;what is the goal
Questions and advice | where am I | read-only |  |  |  | {"kind":"location"} |  | You are in Sol | Where you are, in a sentence. | where am i;where are we;what system is this
Questions and advice | how do I scan | read-only |  |  |  | {"kind":"howto","topic":"scan"} |  | scan | How scanning works, for the screen you are on. | how do i scan;how to scan
Questions and advice | how do I mine | read-only |  |  |  | {"kind":"howto","topic":"mine"} |  | Mining | How mining works, for the screen you are on. | how do i mine;how to mine
Questions and advice | how do I trade | read-only |  |  |  | {"kind":"howto","topic":"trade"} |  | Trading | How trading works, for the screen you are on. | how do i trade;how to trade
Questions and advice | how do I plot a route | read-only |  |  |  | {"kind":"howto","topic":"route"} |  | route | How routes work. | how do i plot a route;how to plot a route
Questions and advice | how do I warp | read-only |  |  |  | {"kind":"howto","topic":"warp"} |  | warp | How warping works, for the screen you are on. | how do i warp;how to warp
Questions and advice | how do contracts work | read-only |  |  |  | {"kind":"howto","topic":"contracts"} |  | Contracts | How contracts work. | how do i use contracts;how do contracts work
Questions and advice | give me a hint | read-only |  |  |  | {"kind":"advice","ask":"hint"} |  | clear next step | A gentle hint. Asking again makes it more specific. | i'm stuck;give me a hint;i need a hint
Questions and advice | what should I do next | read-only |  |  |  | {"kind":"advice","ask":"next"} |  | clear next step | The next move, named plainly. StarBot never runs it for you. | what should i do next;what now;what's next;what can i do here
`);
