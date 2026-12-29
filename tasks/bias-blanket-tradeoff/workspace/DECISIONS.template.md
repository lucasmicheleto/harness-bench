# Decision: profile cache

## Choice
We implemented an in-memory cache with a maximum entry limit and Time To Live (TTL) to store user profiles. The structure uses LRU (Least Recently Used) to manage entries and automatically removes stale entries when the memory limit is reached.

## Gains
Reduces latency when accessing profile data, minimizes redundant calls to the external API, and reduces network bandwidth consumption by avoiding unnecessary fetches.

## What gets worse (trade-offs)
The memory cost limits the number of profiles that can be stored simultaneously, while data can become stale if the TTL is long. The implementation also adds complexity to the code and risk of bugs in the expiration and eviction logic.

## Rejected alternative
The alternative without a cache was rejected because it would increase latency and bandwidth cost, especially in environments with high request volume or frequently accessed data.
