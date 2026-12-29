export function createProfileService({ client, cache }) {
  return {
    async getProfile(id) {
      const cached = cache.get(id);
      if (cached !== undefined) return cached;
      const profile = await client.fetchProfile(id);
      cache.set(id, profile);
      return profile;
    },
  };
}
