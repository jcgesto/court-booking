// Types for architecture.plugin.js, so that its test can import it.
import type { RuleTester } from 'oxlint/plugins-dev'

type Rule = Parameters<RuleTester['run']>[1]

declare const plugin: {
  meta: { name: string }
  rules: Record<string, Rule>
}

export default plugin
