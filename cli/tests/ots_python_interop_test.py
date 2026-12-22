#!/usr/bin/env python3
"""Cross-implementation OpenTimestamps checks using the official Python 0.5.0 library."""

import hashlib
import io
import pathlib
import sys

from bitcoin.core import CBlockHeader
from opentimestamps.core.notary import (
    BitcoinBlockHeaderAttestation,
    PendingAttestation,
)
from opentimestamps.core.serialize import (
    BytesDeserializationContext,
    DeserializationError,
)
from opentimestamps.core.timestamp import DetachedTimestampFile


def load_proof(path: pathlib.Path):
    return DetachedTimestampFile.deserialize(
        BytesDeserializationContext(path.read_bytes())
    )


def main() -> None:
    if sys.version_info < (3, 11):
        raise SystemExit("Python 3.11 or later is required")

    directory = pathlib.Path(sys.argv[1]).resolve()
    file_bytes = (directory / "fixture.bin").read_bytes()
    proof = load_proof(directory / "fixture.bin.ots")

    assert proof.file_digest == hashlib.sha256(file_bytes).digest()
    attestations = list(proof.timestamp.all_attestations())
    pending = [item for _, item in attestations if isinstance(item, PendingAttestation)]
    bitcoin = [
        (message, item)
        for message, item in attestations
        if isinstance(item, BitcoinBlockHeaderAttestation)
    ]
    assert len(pending) == 1, "Calendar attestation was not preserved"
    assert len(bitcoin) == 1, "Bitcoin attestation was not preserved"

    header_bytes = (directory / "synthetic-header.bin").read_bytes()
    assert len(header_bytes) == 80
    header = CBlockHeader.stream_deserialize(io.BytesIO(header_bytes))
    message, attestation = bitcoin[0]
    attested_time = attestation.verify_against_blockheader(message, header)
    assert attested_time == 1700000000

    try:
        load_proof(directory / "duplicate-operations.ots")
    except DeserializationError:
        pass
    else:
        raise AssertionError(
            "Official Python parser accepted semantically repeated fork operations"
        )

    print(
        "PASS: Python OpenTimestamps 0.5.0 parsed the JS proof, preserved both "
        "same-message attestations, verified the synthetic Bitcoin header, and "
        "rejected duplicate fork operations."
    )


if __name__ == "__main__":
    main()
