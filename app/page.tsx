      const rows = (data || []) as PrivateChallenge[];
      setAdminDisputes(rows);
      if (!rows.length) { setAdminDisputeReports([]); return; }
      const playerIds = Array.from(new Set(rows.flatMap(row => [row.challenger_id, row.challenged_player_id].filter(Boolean) as string[])));
      if (playerIds.length) {
        const { data: people } = await supabase.from("profiles").select("id, username, display_name").in("id", playerIds);
        if (!activeRequest) return;
        setChallengeProfiles(current => {
          const names = { ...current };
          (people || []).forEach((person: any) => { names[person.id] = person.display_name || person.username || "VYPR Player"; });
          return names;
        });
      }
      const ids = rows.map(row => row.id);
      const { data: reports, error: reportError } = await supabase.from("challenge_reports")