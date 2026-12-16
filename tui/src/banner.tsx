import React from 'react'
import {Box, Text} from 'ink'
import {theme} from './theme.js'

// Letters from figlet's "ANSI Shadow" and "Small" fonts.
const BIG = [
  ' ██████╗██╗██╗  ██╗    ██╗  ██╗███████╗██████╗ ███╗   ███╗███████╗███████╗',
  '██╔════╝██║██║ ██╔╝    ██║  ██║██╔════╝██╔══██╗████╗ ████║██╔════╝██╔════╝',
  '██║     ██║█████╔╝     ███████║█████╗  ██████╔╝██╔████╔██║█████╗  ███████╗',
  '██║     ██║██╔═██╗     ██╔══██║██╔══╝  ██╔══██╗██║╚██╔╝██║██╔══╝  ╚════██║',
  '╚██████╗██║██║  ██╗    ██║  ██║███████╗██║  ██║██║ ╚═╝ ██║███████╗███████║',
  ' ╚═════╝╚═╝╚═╝  ╚═╝    ╚═╝  ╚═╝╚══════╝╚═╝  ╚═╝╚═╝     ╚═╝╚══════╝╚══════╝',
]
const SMALL = [
  '  ___ ___ _  __  _  _ ___ ___ __  __ ___ ___ ',
  ' / __|_ _| |/ / | || | __| _ \\  \\/  | __/ __|',
  '| (__ | || \' <  | __ | _||   / |\\/| | _|\\__ \\',
  ' \\___|___|_|\\_\\ |_||_|___|_|_\\_|  |_|___|___/',
]

const hex = (n: number) => n.toString(16).padStart(2, '0')
function blend(t: number) {
  const a = [0x4e, 0xa1, 0xff], b = [0x7c, 0x6c, 0xff]
  return '#' + a.map((v, i) => hex(Math.round(v + (b[i] - v) * t))).join('')
}

export function Banner({width, version, model, folder}: {width: number; version: string; model: string; folder: string}) {
  const art = width >= 78 ? BIG : width >= 48 ? SMALL : null
  return (
    <Box flexDirection="column" marginBottom={1}>
      {art ? art.map((line, i) => {
        const chunks = line.match(/.{1,6}/g) || []
        return <Text key={i}>{chunks.map((c, j) => <Text key={j} color={blend(j / Math.max(1, chunks.length - 1))}>{c}</Text>)}</Text>
      }) : <Text bold color={theme.accent}>CIK HERMES</Text>}
      <Text>
        <Text color={theme.accent}>● </Text>
        <Text bold>Cik Hermes</Text>
        <Text dimColor> {version ? 'v' + version : ''} · terminal</Text>
      </Text>
      <Text dimColor>  {model}{folder ? '  ·  ' + folder : ''}</Text>
      <Text dimColor>  Ketik pesan lalu Enter. /help untuk perintah, Esc untuk stop, Ctrl+C dua kali untuk keluar.</Text>
    </Box>
  )
}
