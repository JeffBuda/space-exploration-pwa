import { parseReferenceTable } from './referenceParse';
import type { ReferenceEntry } from './referenceTypes';

/** Lines the chat session answers itself, before any command is read. Rows are the pipe-separated table parsed by `parseReferenceTable` (see that file for the columns). */
export const TALK_ENTRIES: readonly ReferenceEntry[] = parseReferenceTable(`
# group | name | policy | scenario | intentId | engine | expects | after | replyIncludes | result | inputs
Conversation | greeting | chat-only |  |  |  |  |  | I'm StarBot | A friendly hello. The first one of a chat also names the time of day. | hi;hiya;hello;hey;yo;greetings;hello there;hey starbot;good morning;good afternoon;good evening;good night
Conversation | call StarBot by name | chat-only |  |  |  |  |  | Ship status | Say StarBot's name first, or last after a comma, and the line is read without it. The ways speech recognition spells it count too, such as "Starbucks" or "Starbell". The name alone is a hello. | starbot, status;hey star bot status;starbucks, status;starbell, status;co-pilot, status;status, starbucks
Conversation | spell a word out | chat-only |  |  |  |  |  | Docked at | Spelling a command letter by letter is read like saying it, since speech recognition often writes a short word that way. | p-o-r-t;d-o-c-k
Conversation | correct the last try | chat-only |  |  |  |  |  | Docked at | "I said", "I meant" or "like I said" before a command repeats it. What follows "not" is dropped, so the mishearing is not taken for something to leave out. | I said port, not court;no I meant port;like I said, port
Conversation | say a word twice | chat-only |  |  |  |  |  | Docked at | A command word said twice in a row is the command once. | port port;dock dock
Conversation | a word that sounds like a command | chat-only |  |  |  |  |  | Did you mean **Dock at the Sol spaceport**? | A short word that is not a command but sounds like one that would run now ("court" for "port") is taken for that command. It always asks "Proceed?" first, and a read of the ship is answered at once. | court;poured;fort
Conversation | introduction | chat-only |  |  |  |  |  | I'm StarBot | What StarBot is and how it asks before it acts. | what can you do;what do you do;what can you help with
Conversation | answer yes | chat-only | routed |  |  |  | warp | Warp engaged | Runs the order or plan StarBot just proposed with "Proceed?". | yes;y;confirm;ok;okay;yep;yeah;sure;proceed;go ahead;do it;go;go for it;sounds good;make it so;engage;affirmative
Conversation | answer no | chat-only | routed |  |  |  | warp | Cancelled. | Drops the order or plan StarBot just proposed. | no;n;cancel;abort;nope;nevermind;never mind;stop;skip;not now;no thanks
Conversation | stop asking to confirm | chat-only |  |  |  |  |  | confirmations are off | Turns the "Proceed?" prompt off for every order. The choice is kept between visits. | disable confirmation;turn off confirmations;stop asking me to confirm;auto confirm
Conversation | ask to confirm again | chat-only |  |  |  |  |  | Confirmations are already on | Turns the "Proceed?" prompt back on. | enable confirmation;turn on confirmations;always confirm
Conversation | are confirmations on | chat-only |  |  |  |  |  | Confirmations are on | Says whether StarBot asks "Proceed?". | are confirmations on;confirmation status
Conversation | two reads in one line | chat-only |  |  |  |  |  | Cargo: | Answers each read in order. A line with two orders runs neither. | status and cargo;status then cargo
Conversation | echo | chat-only |  |  |  |  |  | hello there | Says your words back. | echo hello there;say hello there;repeat hello there;say again hello there
Conversation | picture | chat-only |  |  |  |  |  | Here it is | Sends an emoji "picture". | give me a picture;make a picture of a cat;generate a picture
Conversation | bad robot | chat-only |  |  |  |  |  | 💩 | A rude reply. | bad;bad robot
`);
