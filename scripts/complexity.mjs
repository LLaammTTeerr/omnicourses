import { createRequire } from 'node:module';

const ts = createRequire(new URL('../src/frontend/package.json', import.meta.url))('typescript');
const { SyntaxKind } = ts;

const NESTED_PARTS = new Map([
  [SyntaxKind.ForStatement, ['statement']],
  [SyntaxKind.ForInStatement, ['statement']],
  [SyntaxKind.ForOfStatement, ['statement']],
  [SyntaxKind.WhileStatement, ['statement']],
  [SyntaxKind.DoStatement, ['statement']],
  [SyntaxKind.SwitchStatement, ['caseBlock']],
  [SyntaxKind.CatchClause, ['block']],
  [SyntaxKind.ConditionalExpression, ['whenTrue', 'whenFalse']],
]);
const LOGICAL_OPERATORS = new Set([SyntaxKind.AmpersandAmpersandToken, SyntaxKind.BarBarToken, SyntaxKind.QuestionQuestionToken]);

const isWrapper = (node) => ts.isParenthesizedExpression(node) || ts.isAsExpression(node) || ts.isSatisfiesExpression(node) || ts.isNonNullExpression(node);
const isLogical = (node) => ts.isBinaryExpression(node) && LOGICAL_OPERATORS.has(node.operatorToken.kind);
const unwrapped = (node) => (isWrapper(node) ? unwrapped(node.expression) : node);
const unwrappedParent = (node) => (isWrapper(node.parent) ? unwrappedParent(node.parent) : node.parent);

function operatorsIn(expression) {
  const node = unwrapped(expression);
  return isLogical(node) ? [...operatorsIn(node.left), node.operatorToken.kind, ...operatorsIn(node.right)] : [];
}

const startsRunOfAnds = (operator, i, operators) => operator === SyntaxKind.AmpersandAmpersandToken && operators[i - 1] !== operator;
const runsOfAnds = (node) => (isLogical(node) && !isLogical(unwrappedParent(node)) ? operatorsIn(node).filter(startsRunOfAnds).length : 0);
const labelledJump = (node) => (ts.isBreakOrContinueStatement(node) && node.label ? 1 : 0);

function branchComplexity(node, nesting, ownCost) {
  const { expression, thenStatement, elseStatement } = node;
  const cost = ownCost + complexityOf(expression, nesting) + complexityOf(thenStatement, nesting + 1);
  if (!elseStatement) return cost;
  if (ts.isIfStatement(elseStatement)) return cost + branchComplexity(elseStatement, nesting, 1);
  return cost + 1 + complexityOf(elseStatement, nesting + 1);
}

function childrenComplexity(node, nesting, nestedParts = []) {
  const nested = nestedParts.map((part) => node[part]);
  let cost = 0;
  ts.forEachChild(node, (child) => {
    cost += complexityOf(child, nested.includes(child) ? nesting + 1 : nesting);
  });
  return cost;
}

function complexityOf(node, nesting) {
  if (ts.isFunctionLike(node)) return 0;
  if (ts.isIfStatement(node)) return branchComplexity(node, nesting, nesting + 1);
  const nestedParts = NESTED_PARTS.get(node.kind);
  return (nestedParts ? nesting + 1 : 0) + runsOfAnds(node) + labelledJump(node) + childrenComplexity(node, nesting, nestedParts);
}

const isNamed = (node) => ts.isVariableDeclaration(node) || ts.isPropertyDeclaration(node) || ts.isPropertyAssignment(node);

function functionName(node) {
  if (node.name) return node.name.getText();
  if (ts.isConstructorDeclaration(node)) return 'constructor';
  let owner = node.parent;
  while (!isNamed(owner) && !ts.isStatement(owner) && !ts.isFunctionLike(owner) && !ts.isSourceFile(owner)) owner = owner.parent;
  return isNamed(owner) ? owner.name.getText() : '(anonymous)';
}

export function functionComplexities(code) {
  const source = ts.createSourceFile('source.ts', code, ts.ScriptTarget.Latest, true);
  const functions = [];
  const visit = (node) => {
    if (ts.isFunctionLike(node) && node.body)
      functions.push({ name: functionName(node), line: source.getLineAndCharacterOfPosition((node.name ?? node).getStart()).line + 1, complexity: childrenComplexity(node, 0) });
    ts.forEachChild(node, visit);
  };
  visit(source);
  return functions;
}
