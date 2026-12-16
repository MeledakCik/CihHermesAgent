// A small Markdown view for answers: headings, lists, quotes, code blocks and inline styles.
import React from 'react'
import {Box, Text} from 'ink'
import {theme} from './theme.js'

function Inline({text}: {text: string}) {
  const parts = text.split(/(\*\*[^*]+\*\*|`[^`]+`|\[[^\]]+\]\([^)]+\))/g).filter(Boolean)
  return (
    <Text>
      {parts.map((part, i) => {
        if (part.startsWith('**') && part.endsWith('**')) return <Text key={i} bold>{part.slice(2, -2)}</Text>
        if (part.startsWith('`') && part.endsWith('`')) return <Text key={i} color={theme.code}>{part.slice(1, -1)}</Text>
        const link = /^\[([^\]]+)\]\(([^)]+)\)$/.exec(part)
        if (link) return <Text key={i}><Text color={theme.accent} underline>{link[1]}</Text><Text dimColor> ({link[2]})</Text></Text>
        return <Text key={i}>{part}</Text>
      })}
    </Text>
  )
}

export function Markdown({text}: {text: string}) {
  const lines = text.replace(/\r/g, '').split('\n')
  const out: React.ReactNode[] = []
  let code: string[] | null = null
  let lang = ''
  lines.forEach((line, i) => {
    const fence = /^```(\S*)/.exec(line.trim())
    if (fence) {
      if (code) {
        out.push(
          <Box key={i} flexDirection="column" borderStyle="round" borderColor={theme.border} paddingX={1}>
            {lang ? <Text dimColor>{lang}</Text> : null}
            {code.map((c, j) => <Text key={j} color={theme.code}>{c || ' '}</Text>)}
          </Box>,
        )
        code = null
      } else {
        code = []
        lang = fence[1]
      }
      return
    }
    if (code) return void code.push(line)
    const heading = /^(#{1,6})\s+(.*)/.exec(line)
    if (heading) return void out.push(<Text key={i} bold color={theme.accent}>{heading[2]}</Text>)
    const bullet = /^(\s*)[-*+]\s+(.*)/.exec(line)
    if (bullet) return void out.push(<Box key={i} paddingLeft={bullet[1].length}><Text color={theme.accent}>• </Text><Inline text={bullet[2]} /></Box>)
    const numbered = /^(\s*)(\d+)[.)]\s+(.*)/.exec(line)
    if (numbered) return void out.push(<Box key={i} paddingLeft={numbered[1].length}><Text color={theme.accent}>{numbered[2]}. </Text><Inline text={numbered[3]} /></Box>)
    const quote = /^>\s?(.*)/.exec(line)
    if (quote) return void out.push(<Box key={i}><Text color={theme.border}>│ </Text><Text italic dimColor>{quote[1]}</Text></Box>)
    if (/^\s*(---|\*\*\*)\s*$/.test(line)) return void out.push(<Text key={i} color={theme.border}>────────────</Text>)
    out.push(<Inline key={i} text={line || ' '} />)
  })
  if (code) (code as string[]).forEach((c, j) => out.push(<Text key={'c' + j} color={theme.code}>{c || ' '}</Text>))
  return <Box flexDirection="column">{out}</Box>
}
