#!/usr/bin/env node
import process from 'node:process';
import { runCli } from '../src/commands.js';

const code = runCli(process.argv.slice(2), { env: process.env, cwd: process.cwd() });
process.exitCode = code;
