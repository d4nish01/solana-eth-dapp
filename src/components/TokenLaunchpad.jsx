import { useState } from "react";
import { Keypair, SystemProgram, Transaction } from "@solana/web3.js";
import { useConnection, useWallet } from '@solana/wallet-adapter-react';
import {
    TOKEN_2022_PROGRAM_ID,
    getMintLen,
    getAssociatedTokenAddressSync,
    createInitializeMetadataPointerInstruction,
    createInitializeMintInstruction,
    createAssociatedTokenAccountInstruction,
    createMintToInstruction,
    TYPE_SIZE,
    LENGTH_SIZE,
    ExtensionType,
} from "@solana/spl-token"
import { createInitializeInstruction, pack } from '@solana/spl-token-metadata';

const DECIMALS = 9;

export function TokenLaunchpad() {
    const { connection } = useConnection();
    const wallet = useWallet();
    const [name, setName] = useState('');
    const [symbol, setSymbol] = useState('');
    const [uri, setUri] = useState('');
    const [supply, setSupply] = useState('');
    const [busy, setBusy] = useState(false);

    const canCreate = Boolean(wallet.publicKey) && Boolean(name.trim()) && Boolean(symbol.trim()) && !busy;

    async function createToken() {
        const tokenName = name.trim();
        const tokenSymbol = symbol.trim();
        if (!wallet.publicKey || !tokenName || !tokenSymbol) return;

        setBusy(true);
        try {
            const mintKeypair = Keypair.generate();
            const metadata = {
                mint: mintKeypair.publicKey,
                name: tokenName,
                symbol: tokenSymbol,
                uri: uri.trim(),
                additionalMetadata: [],
            };

            const mintLen = getMintLen([ExtensionType.MetadataPointer]);
            const metadataLen = TYPE_SIZE + LENGTH_SIZE + pack(metadata).length;

            const lamports = await connection.getMinimumBalanceForRentExemption(mintLen + metadataLen);

            const instructions = [
                SystemProgram.createAccount({
                    fromPubkey: wallet.publicKey,
                    newAccountPubkey: mintKeypair.publicKey,
                    space: mintLen,
                    lamports,
                    programId: TOKEN_2022_PROGRAM_ID,
                }),
                createInitializeMetadataPointerInstruction(mintKeypair.publicKey, wallet.publicKey, mintKeypair.publicKey, TOKEN_2022_PROGRAM_ID),
                createInitializeMintInstruction(mintKeypair.publicKey, DECIMALS, wallet.publicKey, null, TOKEN_2022_PROGRAM_ID),
                createInitializeInstruction({
                    programId: TOKEN_2022_PROGRAM_ID,
                    mint: mintKeypair.publicKey,
                    metadata: mintKeypair.publicKey,
                    name: metadata.name,
                    symbol: metadata.symbol,
                    uri: metadata.uri,
                    mintAuthority: wallet.publicKey,
                    updateAuthority: wallet.publicKey,
                }),
            ];

            // An empty supply field means "no initial supply", not a parse failure.
            const supplyAmount = Number(supply);
            if (supply.trim() && Number.isFinite(supplyAmount) && supplyAmount > 0) {
                const ata = getAssociatedTokenAddressSync(
                    mintKeypair.publicKey, wallet.publicKey, false, TOKEN_2022_PROGRAM_ID);
                instructions.push(
                    createAssociatedTokenAccountInstruction(
                        wallet.publicKey, ata, wallet.publicKey, mintKeypair.publicKey, TOKEN_2022_PROGRAM_ID),
                    createMintToInstruction(
                        mintKeypair.publicKey, ata, wallet.publicKey,
                        BigInt(Math.floor(supplyAmount * 10 ** DECIMALS)), [], TOKEN_2022_PROGRAM_ID),
                );
            }

            const transaction = new Transaction().add(...instructions);

            transaction.feePayer = wallet.publicKey;
            transaction.recentBlockhash = (await connection.getLatestBlockhash()).blockhash;
            transaction.partialSign(mintKeypair);

            await wallet.sendTransaction(transaction, connection);
        } finally {
            setBusy(false);
        }
    }

    return <div style={{
        height: '100vh',
        display: 'flex',
        justifyContent: 'center',
        alignItems: 'center',
        flexDirection: 'column'
    }}>
        <h1>Solana Token Launchpad</h1>
        <input className='inputText' type='text' placeholder='Name' value={name} onChange={(e) => setName(e.target.value)} /> <br />
        <input className='inputText' type='text' placeholder='Symbol' value={symbol} onChange={(e) => setSymbol(e.target.value)} /> <br />
        <input className='inputText' type='text' placeholder='Image URL' value={uri} onChange={(e) => setUri(e.target.value)} /> <br />
        <input className='inputText' type='text' placeholder='Initial Supply' value={supply} onChange={(e) => setSupply(e.target.value)} /> <br />
        <button onClick={createToken} className='btn' disabled={!canCreate}>
            {busy ? 'Creating…' : 'Create a token'}
        </button>
    </div>
}
