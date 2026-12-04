const STOP_SIGNALS = ['SIGTERM', 'SIGINT'];

for (const signal of STOP_SIGNALS) process.once(signal, () => process.exit(0));
