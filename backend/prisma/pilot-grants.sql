BEGIN;
GRANT USAGE ON SCHEMA public TO agromanage_app;
GRANT SELECT, INSERT ON TABLE public."User", public."Farm", public."FarmMember",
  public."FarmInvitation", public."Season", public."Movement", public."MovementRevision",
  public."ExpensePayment", public."FarmSplit", public."Harvest", public."Sale",
  public."Receipt" TO agromanage_app;
GRANT UPDATE, DELETE ON TABLE public."User" TO agromanage_app;
GRANT UPDATE ("name","crop","municipality","description","version","archivedAt") ON TABLE public."Farm" TO agromanage_app;
GRANT UPDATE ("status", "closedAt") ON TABLE public."FarmInvitation" TO agromanage_app;
GRANT UPDATE ("role", "joinedAt", "revokedAt") ON TABLE public."FarmMember" TO agromanage_app;
GRANT SELECT, INSERT, DELETE, UPDATE ("lastActiveAt") ON TABLE public."LoginSession" TO agromanage_app;
GRANT SELECT, INSERT, DELETE, UPDATE ("jpeg") ON TABLE public."ProfilePhoto" TO agromanage_app;
COMMIT;
