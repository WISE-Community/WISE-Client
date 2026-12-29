import { authorsForSubmit, getAuthorRequirement, getTeamMembers } from './authorChoice';

describe('authorChoice', () => {
  describe('getTeamMembers', () => {
    it('pairs each member id with its name', () => {
      expect(getTeamMembers([5, 6], ['Amy Lee', 'Bo Chen'])).toEqual([
        { id: 5, name: 'Amy Lee' },
        { id: 6, name: 'Bo Chen' }
      ]);
    });

    it('numbers the members rather than risk a name on the wrong id', () => {
      expect(getTeamMembers([5, 6], ['Amy Lee'])).toEqual([
        { id: 5, name: '#1' },
        { id: 6, name: '#2' }
      ]);
    });

    it('has no members when the ids are missing or malformed', () => {
      expect(getTeamMembers(undefined, ['Amy'])).toEqual([]);
      expect(getTeamMembers(['5'], ['Amy'])).toEqual([]);
    });
  });

  describe('getAuthorRequirement', () => {
    const amy = { id: 5, name: 'Amy' };
    const bo = { id: 6, name: 'Bo' };

    it('omits authors when told to', () => {
      expect(getAuthorRequirement(true, [amy]).kind).toEqual('omit');
    });

    it('blocks a session that has no members, records one member, asks a team', () => {
      expect(getAuthorRequirement(false, []).kind).toEqual('unavailable');
      expect(getAuthorRequirement(false, [amy])).toEqual({ kind: 'single', userId: 5 });
      expect(getAuthorRequirement(false, [amy, bo]).kind).toEqual('choose');
    });
  });

  describe('authorsForSubmit', () => {
    const team = getAuthorRequirement(false, [
      { id: 5, name: 'A' },
      { id: 6, name: 'B' }
    ]);

    it('needs at least one member of the team, deduplicated and sorted', () => {
      expect(authorsForSubmit(team, [])).toEqual({ ok: false });
      expect(authorsForSubmit(team, null)).toEqual({ ok: false });
      expect(authorsForSubmit(team, [6, 5, 6])).toEqual({ ok: true, userIds: [5, 6] });
    });

    it('refuses anyone outside the team', () => {
      expect(authorsForSubmit(team, [5, 99])).toEqual({ ok: false });
    });

    it('ignores the selection when there is nothing to choose', () => {
      expect(authorsForSubmit({ kind: 'single', userId: 5 }, [99])).toEqual({
        ok: true,
        userIds: [5]
      });
      expect(authorsForSubmit({ kind: 'omit' }, [99])).toEqual({ ok: true });
      expect(authorsForSubmit({ kind: 'unavailable' }, [5])).toEqual({ ok: false });
    });
  });
});
