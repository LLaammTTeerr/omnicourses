import axe from 'axe-core';

export async function axeFindings(rules: readonly string[]): Promise<string[]> {
  const { violations } = await axe.run(document, { runOnly: { type: 'rule', values: [...rules] }, resultTypes: ['violations'] });
  return violations.flatMap((rule) => rule.nodes.map((node) => `${rule.id} (${rule.impact}): ${node.target.flat().join(' ')}`));
}
