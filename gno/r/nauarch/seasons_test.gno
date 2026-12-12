package nauarch

import (
	"strconv"
	"strings"
	"testing"

	"gno.land/p/nt/testutils/v0"
	"gno.land/p/nt/uassert/v0"
)

func bountyCount(b *Battle, seat int) int {
	n := 0
	for _, bt := range dailyBoard(today()) {
		if meets(bt.Kind, b, seat) {
			n++
		}
	}
	return n
}

func TestDailyBoardIsStableAndDistinct(t *testing.T) {
	for day := int64(0); day < 30; day++ {
		a, b := dailyBoard(day), dailyBoard(day)
		if len(a) != BountiesDaily {
			t.Fatalf("day %d has %d bounties", day, len(a))
		}
		seen := map[string]bool{}
		for i := range a {
			if a[i].Kind != b[i].Kind || seen[a[i].Kind] {
				t.Fatalf("day %d board is not stable and distinct", day)
			}
			seen[a[i].Kind] = true
		}
	}
}

func TestDuelLeagueOrdersByDuelWinsThenXP(t *testing.T) {
	x := &Standing{Addr: testutils.TestAddress("league-x"), XP: 50, DuelWins: 1}
	y := &Standing{Addr: testutils.TestAddress("league-y"), XP: 10, DuelWins: 2}
	z := &Standing{Addr: testutils.TestAddress("league-z"), XP: 90}
	list := rerank(nil, x, true)
	list = rerank(list, y, true)
	list = rerank(list, z, true)
	if len(list) != 2 || list[0] != y || list[1] != x {
		t.Fatal("duel league ranks duel wins first and skips captains without one")
	}
	byXP := rerank(rerank(rerank(nil, x, false), y, false), z, false)
	if byXP[0] != z || byXP[2] != y {
		t.Fatal("the season board ranks by XP")
	}
}

func TestBountiesSeasonAndPodium(cur realm, t *testing.T) {
	ivy := testutils.TestAddress("season-ivy")
	jon := testutils.TestAddress("season-jon")
	testing.SkipHeights(DaysPerSeason * BlocksPerDay)
	n := seasonNow()
	board := dailyBoard(today())
	beatNauarch(cur, t, ivy, 2)
	paid := 0
	for _, bt := range board {
		won := bt.Kind == "swift" || bt.Kind == "unscathed" || bt.Kind == "nauarch" || bt.Kind == "marksman"
		done := strings.Contains(BountiesJSON(ivy), `"kind":"`+bt.Kind+`","title":"`+bt.Title+`","note":"`+bt.Note+`","gold":10,"xp":25,"done_in":null`)
		if won == done {
			t.Fatalf("bounty %s: expected done=%v: %s", bt.Kind, won, BountiesJSON(ivy))
		}
		if won {
			paid++
		}
	}
	if paid > 0 && !strings.Contains(BountiesJSON(ivy), `"paid_gold":10}`) {
		t.Fatalf("a done mission says what it paid: %s", BountiesJSON(ivy))
	}
	st := standingOf(seasonOf(n), ivy)
	if st.Bounties != paid || st.Battles != 1 || st.XP <= XPWin {
		t.Fatalf("ivy's season standing: %+v", st)
	}
	if !strings.Contains(SeasonJSON(-1), `"account":"`+ivy.String()+`"`) || !strings.Contains(Render("season"), "Season "+strconv.Itoa(n)) {
		t.Fatalf("the season board is public: %s", SeasonJSON(-1))
	}
	testing.SetRealm(testing.NewUserRealm(ivy))
	uassert.AbortsWithMessage(t, cur, ErrSeasonOpen.Error(), func() { ClaimSeasonSkin(cross(cur), n) })
	uassert.AbortsWithMessage(t, cur, ErrSeasonOnly.Error(), func() { ClaimSkin(cross(cur), "season-gold") })
	testing.SkipHeights(DaysPerSeason * BlocksPerDay)
	place := -1
	for i, s := range seasonOf(n).ByXP {
		if s.Addr == ivy {
			place = i
		}
	}
	if place != 0 {
		t.Fatalf("ivy alone scored in a fresh season, so she leads it: place %d", place)
	}
	tid := ClaimSeasonSkin(cross(cur), n)
	if tid != "skin/"+PodiumSkins[place]+"/"+strconv.Itoa(n) || !owns(ivy, tid) {
		t.Fatalf("ivy takes the season colours: %s", tid)
	}
	uassert.AbortsWithMessage(t, cur, ErrSeasonClaimed.Error(), func() { ClaimSeasonSkin(cross(cur), n) })
	if !strings.Contains(SeasonJSON(n), `"claimed":["`) {
		t.Fatalf("the season lists who took its colours: %s", SeasonJSON(n))
	}
	EquipSkin(cross(cur), tid)
	if !strings.Contains(PlayerJSON(ivy), `"skin":"`+PodiumSkins[place]+`"`) {
		t.Fatal("season colours can be flown")
	}
	testing.SetRealm(testing.NewUserRealm(jon))
	uassert.AbortsWithMessage(t, cur, ErrNotOnPodium.Error(), func() { ClaimSeasonSkin(cross(cur), n) })
	if Render("season/"+strconv.Itoa(seasonNow()+1)) != notFound() {
		t.Fatal("future seasons are not found")
	}
}
