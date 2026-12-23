// The PyBot grammar over the pre-pass text (SPEC section 2). Every rule that consumes a token also consumes the
// spaces after it. Every statement and block has a recovery alternative, so the parse always succeeds: the first
// Invalid node is the first syntax error (parse.ts). Node building lives in the builders, not here.

{
  const b = options.build;
  function span(loc) {
    return options.span(loc.start.offset, loc.end.offset);
  }
}

Module
  = items:(Blank / Statement / Recover)* !. { return b.module(items, span(location())); }

Blank
  = _ "\n" { return null; }

Statement
  = Compound
  / SimpleLine

SimpleLine
  = _ statement:SimpleStmts "\n" { return statement; }

Recover
  = $[^\n]+ "\n"? { return b.invalid("syntax", span(location())); }

RecoverBlock
  = $[^\n\u0002]+ "\n"? { return b.invalid("syntax", span(location())); }

BlockItems
  = items:(Blank / Statement / RecoverBlock)* { return items; }

Suite
  = _ ":" _ body:SimpleStmts "\n" { return [body]; }
  / _ ":" _ "\n" Blank* INDENT items:BlockItems DEDENT { return b.compact(items); }

Compound
  = IfStmt
  / WhileStmt
  / ForStmt
  / DefStmt
  / DecoratedDef
  / ClassStmt
  / TryStmt
  / WithStmt
  / AsyncStmt

IfStmt
  = _ "if" !IDCHAR _ test:Expression body:Suite orelse:ElseChain? {
      return b.ifStatement(test, body, orelse ?? [], span(location()));
    }

ElseChain
  = _ "elif" !IDCHAR _ test:Expression body:Suite orelse:ElseChain? {
      return [b.ifStatement(test, body, orelse ?? [], span(location()))];
    }
  / ElseSuite

ElseSuite
  = _ "else" !IDCHAR body:Suite { return body; }

WhileStmt
  = _ "while" !IDCHAR _ test:Expression body:Suite orelse:ElseSuite? {
      return b.whileStatement(test, body, orelse ?? [], span(location()));
    }

ForStmt
  = _ "for" !IDCHAR _ target:TargetList "in" !IDCHAR _ iter:Expression body:Suite orelse:ElseSuite? {
      return b.forStatement({ target, iter }, body, orelse ?? [], span(location()));
    }

DefStmt
  = _ "def" !IDCHAR _ name:Ident "(" _ params:DefParamList? ")" _ returns:ReturnAnnotation? body:Suite {
      return b.functionDef(name, { params: params ?? [], returns: returns ?? null }, body, span(location()));
    }

ReturnAnnotation
  = "->" _ annotation:Expression { return annotation; }

DefParamList
  = first:DefParam rest:("," _ param:DefParam { return param; })* ("," _)? { return [first, ...rest]; }

DefParam
  = name:Ident annotation:(":" _ type:Expression { return type; })? defaultValue:("=" _ value:Expression { return value; })? {
      return b.param(name, annotation, defaultValue, span(location()));
    }

ParamList
  = first:Param rest:("," _ param:Param { return param; })* ("," _)? { return [first, ...rest]; }

Param
  = name:Ident defaultValue:("=" _ value:Expression { return value; })? {
      return b.param(name, null, defaultValue, span(location()));
    }

DecoratedDef
  = decorators:DecoratorLine+ definition:DefStmt { return b.decorate(definition, decorators); }

DecoratorLine
  = _ "@" _ decorator:Expression "\n" { return decorator; }

ClassStmt
  = _ "class" !IDCHAR _ Ident bases:("(" _ args:ArgList? ")" _ { return args ?? []; })? body:Suite {
      return b.unsupported("class", [...(bases ?? []), ...b.compact(body)], span(location()));
    }

TryStmt
  = _ "try" !IDCHAR body:Suite clauses:TryClause* {
      return b.unsupported("try", [...b.compact(body), ...clauses.flat()], span(location()));
    }

TryClause
  = _ ("except" / "else" / "finally") !IDCHAR head:(_ value:Expression { return [value]; })? _ ("as" !IDCHAR _ Ident)? body:Suite {
      return [...(head ?? []), ...b.compact(body)];
    }

WithStmt
  = _ "with" !IDCHAR _ items:WithItem rest:("," _ item:WithItem { return item; })* body:Suite {
      return b.unsupported("with", [...[items, ...rest].flat(), ...b.compact(body)], span(location()));
    }

WithItem
  = value:Expression alias:("as" !IDCHAR _ target:BitOr { return [target]; })? { return [value, ...(alias ?? [])]; }

AsyncStmt
  = _ "async" !IDCHAR _ inner:(DefStmt / ForStmt / WithStmt) {
      return b.unsupported("async", [inner], span(location()));
    }

SimpleStmts
  = first:SmallStmt rest:(";" _ statement:SmallStmt { return statement; })* (";" _)? {
      return b.simpleLine([first, ...rest], span(location()));
    }

SmallStmt
  = KeywordStmt
  / ReturnStmt
  / UnsupportedSmall
  / ImportStmt
  / FromStmt
  / ExprStmt

KeywordStmt
  = "pass" !IDCHAR _ { return b.keyword("Pass", span(location())); }
  / "break" !IDCHAR _ { return b.keyword("Break", span(location())); }
  / "continue" !IDCHAR _ { return b.keyword("Continue", span(location())); }

ReturnStmt
  = "return" !IDCHAR _ value:Expression? { return b.returnStatement(value, span(location())); }

UnsupportedSmall
  = "global" !IDCHAR _ Ident ("," _ Ident)* { return b.unsupported("global", [], span(location())); }
  / "nonlocal" !IDCHAR _ Ident ("," _ Ident)* { return b.unsupported("nonlocal", [], span(location())); }
  / "del" !IDCHAR _ targets:ExpressionItems { return b.unsupported("del", targets, span(location())); }
  / "assert" !IDCHAR _ test:ExpressionItems { return b.unsupported("assert", test, span(location())); }
  / "raise" !IDCHAR _ value:Expression? cause:("from" !IDCHAR _ causeValue:Expression { return causeValue; })? {
      return b.unsupported("raise", [value, cause].filter((item) => item !== null), span(location()));
    }

ImportStmt
  = "import" !IDCHAR _ aliases:ModuleAliases { return b.importStatement(aliases, span(location())); }

ModuleAliases
  = first:ModuleAlias rest:("," _ alias:ModuleAlias { return alias; })* { return [first, ...rest]; }

ModuleAlias
  = name:DottedName alias:AsName? { return b.alias(name, alias, span(location())); }

FromStmt
  = "from" !IDCHAR _ dots:("." _ { return 1; })* name:DottedName? "import" !IDCHAR _ names:ImportNames {
      return b.importFrom(name, dots.length, names, span(location()));
    }

ImportNames
  = "*" _ { return [b.alias("*", null, span(location()))]; }
  / "(" _ names:ImportAliases ("," _)? ")" _ { return names; }
  / ImportAliases

ImportAliases
  = first:ImportAlias rest:("," _ alias:ImportAlias { return alias; })* { return [first, ...rest]; }

ImportAlias
  = name:Ident alias:AsName? { return b.alias(name, alias, span(location())); }

AsName
  = "as" !IDCHAR _ name:Ident { return name; }

DottedName
  = name:$(NAME ("." NAME)*) _ { return name; }

ExprStmt
  = target:ExpressionList op:AugOp value:ExpressionList { return b.augAssign(target, op, value, span(location())); }
  / targets:(target:ExpressionList "=" !"=" _ { return target; })+ value:ExpressionList {
      return b.assign(targets, value, span(location()));
    }
  / value:ExpressionList { return b.exprStatement(value, span(location())); }

AugOp
  = "**=" _ { return "Pow"; }
  / "//=" _ { return "FloorDiv"; }
  / ">>=" _ { return "RShift"; }
  / "<<=" _ { return "LShift"; }
  / "+=" _ { return "Add"; }
  / "-=" _ { return "Sub"; }
  / "*=" _ { return "Mult"; }
  / "/=" _ { return "Div"; }
  / "%=" _ { return "Mod"; }
  / "&=" _ { return "BitAnd"; }
  / "|=" _ { return "BitOr"; }
  / "^=" _ { return "BitXor"; }
  / "@=" _ { return "MatMult"; }

TargetList
  = first:BitOr rest:("," _ item:BitOr { return item; })* trailing:("," _)? {
      return rest.length === 0 && trailing === null ? first : b.sequence("Tuple", [first, ...rest], span(location()));
    }

ExpressionList
  = items:ExpressionItems trailing:("," _)? {
      return items.length === 1 && trailing === null ? items[0] : b.sequence("Tuple", items, span(location()));
    }

ExpressionItems
  = first:Expression rest:("," _ item:Expression { return item; })* { return [first, ...rest]; }

Expression
  = Lambda
  / YieldExpr
  / Ternary

YieldExpr
  = "yield" !IDCHAR _ "from" !IDCHAR _ value:Expression { return b.unsupported("yield", [value], span(location())); }
  / "yield" !IDCHAR _ value:ExpressionList? { return b.unsupported("yield", value === null ? [] : [value], span(location())); }

Lambda
  = "lambda" !IDCHAR _ params:ParamList? ":" _ body:Expression {
      return b.lambda(params ?? [], body, span(location()));
    }

Ternary
  = body:OrTest "if" !IDCHAR _ test:OrTest "else" !IDCHAR _ orelse:Expression {
      return b.ifExp(test, body, orelse, span(location()));
    }
  / OrTest

OrTest
  = first:AndTest rest:("or" !IDCHAR _ value:AndTest { return value; })* {
      return b.boolChain("Or", [first, ...rest], span(location()));
    }

AndTest
  = first:NotTest rest:("and" !IDCHAR _ value:NotTest { return value; })* {
      return b.boolChain("And", [first, ...rest], span(location()));
    }

NotTest
  = "not" !IDCHAR _ operand:NotTest { return b.unaryOp("Not", operand, span(location())); }
  / Comparison

Comparison
  = left:BitOr steps:CompareStep* { return b.compareChain(left, steps, span(location())); }

CompareStep
  = op:CompareOp operand:BitOr { return { op, operand }; }

CompareOp
  = "==" _ { return "Eq"; }
  / "!=" _ { return "NotEq"; }
  / "<=" _ { return "LtE"; }
  / ">=" _ { return "GtE"; }
  / "<" _ { return "Lt"; }
  / ">" _ { return "Gt"; }
  / "is" !IDCHAR _ "not" !IDCHAR _ { return "IsNot"; }
  / "is" !IDCHAR _ { return "Is"; }
  / "not" !IDCHAR _ "in" !IDCHAR _ { return "NotIn"; }
  / "in" !IDCHAR _ { return "In"; }

BitOr
  = first:BitXor steps:("|" !"=" _ operand:BitXor { return { op: "BitOr", operand }; })* {
      return b.binaryChain(first, steps, span(location()));
    }

BitXor
  = first:BitAnd steps:("^" !"=" _ operand:BitAnd { return { op: "BitXor", operand }; })* {
      return b.binaryChain(first, steps, span(location()));
    }

BitAnd
  = first:Shift steps:("&" !"=" _ operand:Shift { return { op: "BitAnd", operand }; })* {
      return b.binaryChain(first, steps, span(location()));
    }

Shift
  = first:Arith steps:ShiftStep* { return b.binaryChain(first, steps, span(location())); }

ShiftStep
  = "<<" !"=" _ operand:Arith { return { op: "LShift", operand }; }
  / ">>" !"=" _ operand:Arith { return { op: "RShift", operand }; }

Arith
  = first:Term steps:ArithStep* { return b.binaryChain(first, steps, span(location())); }

ArithStep
  = "+" !"=" _ operand:Term { return { op: "Add", operand }; }
  / "-" !"=" _ operand:Term { return { op: "Sub", operand }; }

Term
  = first:Factor steps:TermStep* { return b.binaryChain(first, steps, span(location())); }

TermStep
  = "//" !"=" _ operand:Factor { return { op: "FloorDiv", operand }; }
  / "*" !("*" / "=") _ operand:Factor { return { op: "Mult", operand }; }
  / "/" !("/" / "=") _ operand:Factor { return { op: "Div", operand }; }
  / "%" !"=" _ operand:Factor { return { op: "Mod", operand }; }
  / "@" !"=" _ operand:Factor { return { op: "MatMult", operand }; }

Factor
  = "-" _ operand:Factor { return b.unaryOp("USub", operand, span(location())); }
  / "+" _ operand:Factor { return b.unaryOp("UAdd", operand, span(location())); }
  / "~" _ operand:Factor { return b.unaryOp("Invert", operand, span(location())); }
  / Power

Power
  = base:AwaitPrimary exponent:("**" !"=" _ value:Factor { return value; })? {
      return exponent === null ? base : b.binary(base, "Pow", exponent, span(location()));
    }

AwaitPrimary
  = "await" !IDCHAR _ operand:Primary { return b.unsupported("await", [operand], span(location())); }
  / Primary

Primary
  = head:Atom trailers:Trailer* { return b.postfix(head, trailers, span(location())); }

Trailer
  = "." _ name:NAME _ { return { kind: "attr", name }; }
  / "(" _ args:ArgList? ")" _ { return { kind: "call", args: args ?? [] }; }
  / "[" _ slice:SubscriptList "]" _ { return { kind: "sub", slice }; }

SubscriptList
  = first:SubItem rest:("," _ item:SubItem { return item; })* trailing:("," _)? {
      return b.tupleOrSingle([first, ...rest], rest.length > 0 || trailing !== null, span(location()));
    }

SubItem
  = Slice
  / Expression

Slice
  = lower:Expression? ":" _ upper:Expression? step:(":" _ value:Expression? { return value; })? {
      return b.slice([lower, upper, step ?? null], span(location()));
    }

ArgList
  = first:Arg rest:("," _ arg:Arg { return arg; })* ("," _)? { return [first, ...rest]; }

Arg
  = name:NAME _ "=" !"=" _ value:Expression {
      return b.keywordArg(name, value, span(location()));
    }
  / Namedish

Atom
  = ConstantWord
  / StringLiteral
  / NumberAtom
  / name:Ident { return b.name(name, span(location())); }
  / ParenAtom
  / ListAtom
  / BraceAtom

ConstantWord
  = "True" !IDCHAR _ { return b.constant({ type: "bool", value: true }, span(location())); }
  / "False" !IDCHAR _ { return b.constant({ type: "bool", value: false }, span(location())); }
  / "None" !IDCHAR _ { return b.constant({ type: "None", value: null }, span(location())); }

StringLiteral
  = prefix:$("rb"i / "br"i / "rf"i / "fr"i / [rRbBuUfF])? quoted:Quoted _ {
      return b.stringLiteral(prefix ?? "", quoted.body, quoted.triple, span(location()));
    }

Quoted
  = '"""' body:$(("\\" . / !'"""' .)*) '"""' { return { body, triple: true }; }
  / "'''" body:$(("\\" . / !"'''" .)*) "'''" { return { body, triple: true }; }
  / '"' body:$(("\\" . / [^"\\\n])*) '"' { return { body, triple: false }; }
  / "'" body:$(("\\" . / [^'\\\n])*) "'" { return { body, triple: false }; }

NumberAtom
  = $("0" [xX] [0-9a-fA-F_]+) !IDCHAR _ { return b.unsupported("hex_number", [], span(location())); }
  / $("0" [oO] [0-7_]+) !IDCHAR _ { return b.unsupported("octal_number", [], span(location())); }
  / $("0" [bB] [01_]+) !IDCHAR _ { return b.unsupported("binary_number", [], span(location())); }
  / $(FloatBody [jJ] / DecInt [jJ]) !IDCHAR _ { return b.unsupported("complex_number", [], span(location())); }
  / text:$FloatBody !IDCHAR _ { return b.floatLiteral(text, span(location())); }
  / text:$DecInt !IDCHAR _ { return b.intLiteral(text, span(location())); }

DecInt
  = "0" ("_"? "0")*
  / [1-9] ("_"? [0-9])*

DigitPart
  = [0-9] ("_"? [0-9])*

Exponent
  = [eE] [+-]? DigitPart

FloatBody
  = DigitPart "." DigitPart? Exponent?
  / "." DigitPart Exponent?
  / DigitPart Exponent

ParenAtom
  = "(" _ ")" _ { return b.sequence("Tuple", [], span(location())); }
  / "(" _ head:Namedish _ clauses:CompClauses ")" _ {
      return b.unsupported("comprehension", [head, ...clauses], span(location()));
    }
  / "(" _ items:ItemList ")" _ { return b.tupleOrSingle(items.items, items.comma, span(location())); }

ListAtom
  = "[" _ "]" _ { return b.sequence("List", [], span(location())); }
  / "[" _ head:Namedish _ clauses:ListCompClauses "]" _ {
      return b.listComp(head, clauses, span(location()));
    }
  / "[" _ items:ItemList "]" _ { return b.sequence("List", items.items, span(location())); }

BraceAtom
  = "{" _ "}" _ { return b.dictFrom([], span(location())); }
  / "{" _ key:Namedish ":" _ value:Expression _ clauses:CompClauses "}" _ {
      return b.unsupported("comprehension", [key, value, ...clauses], span(location()));
    }
  / "{" _ head:Namedish _ clauses:CompClauses "}" _ {
      return b.unsupported("comprehension", [head, ...clauses], span(location()));
    }
  / "{" _ first:DictPair rest:("," _ pair:DictPair { return pair; })* ("," _)? "}" _ {
      return b.dictFrom([first, ...rest], span(location()));
    }
  / "{" _ items:ItemList "}" _ { return b.unsupported("set", items.items, span(location())); }

DictPair
  = key:Expression ":" _ value:Expression { return [key, value]; }

ItemList
  = first:Namedish rest:("," _ item:Namedish { return item; })* trailing:("," _)? {
      return { items: [first, ...rest], comma: rest.length > 0 || trailing !== null };
    }

ListCompClauses
  = ListCompClause+

ListCompClause
  = "for" !IDCHAR _ target:TargetList "in" !IDCHAR _ iter:OrTest ifs:CompIf* {
      return { target, iter, ifs, span: span(location()) };
    }

CompIf
  = "if" !IDCHAR _ test:OrTest { return test; }

CompClauses
  = clauses:ListCompClause+ { return clauses.flatMap((c) => [c.target, c.iter, ...c.ifs]); }

Namedish
  = name:NAME _ ":=" _ value:Expression {
      return b.unsupported("walrus", [b.name(name, span(location())), value], span(location()));
    }
  / Expression

NAME "identifier"
  = name:$([A-Za-z_] [A-Za-z0-9_]*) &{ return !options.keywords.includes(name); } { return name; }

Ident
  = name:NAME _ { return name; }

IDCHAR
  = [A-Za-z0-9_]

INDENT
  = "\u0001"

DEDENT
  = "\u0002"

_
  = [ ]*
