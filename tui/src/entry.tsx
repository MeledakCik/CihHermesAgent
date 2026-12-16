#!/usr/bin/env node
// Cik Hermes in the terminal. Inspired by the ui-tui of NousResearch hermes-agent (MIT, © 2025 Nous Research);
// written from scratch for Cik Hermes on public Ink.
import React from 'react'
import {render} from 'ink'
import {App} from './app.js'
import {Client, readDiscovery} from './client.js'

async function main() {
  if (!process.stdin.isTTY) {
    console.error('Jalankan di terminal (Windows Terminal, PowerShell, atau cmd).')
    process.exit(1)
  }
  const found = readDiscovery()
  const client = new Client()
  try {
    if (!found) throw new Error('missing')
    await client.connect(found)
  } catch {
    console.error('\nBelum tersambung. Buka aplikasi Cik Hermes (cukup di tray), aktifkan Pengaturan → Cik Hermes di terminal, lalu jalankan lagi.\n')
    process.exit(1)
  }
  const app = render(<App client={client} />, {exitOnCtrlC: false})
  await app.waitUntilExit()
  process.exit(0)
}

void main()
