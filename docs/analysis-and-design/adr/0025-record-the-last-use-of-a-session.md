# ADR 0025: Record the last use of a session

Status: Accepted

## Context

Settings can list several sessions from the same browser and operating system. The sign-in time identifies when a session began, but students also need to see which session has been active most recently.

## Decision

Store a nullable last-used timestamp on each session. A valid authenticated request records use at most once per five minutes per session. For older sessions with no recorded use, show the known refresh or sign-in time. Sign out other devices with a single operation scoped to the signed-in account that excludes the current session.

## Consequences

The displayed time is approximate. A refresh or activity after the interval can move it forward. The account owns the timestamp and it follows the session's existing deletion and retention rules. The migration leaves existing sessions usable.
