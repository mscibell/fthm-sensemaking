-- Starter content so a fresh full-app install is not empty. Safe to run repeatedly
-- (ON CONFLICT DO NOTHING). Delete or replace all of this with your own board; the
-- app works fine with zero seeded entries. This mirrors the demo board in
-- public/demo-data.js so both modes tell the same example story.

INSERT INTO projects (slug, name, created_at)
VALUES ('onboarding-redesign', 'Onboarding redesign', 0)
ON CONFLICT (slug) DO NOTHING;

INSERT INTO entries (id, project, category, title, url, note, tags, added_by, created_at)
VALUES
  ('seed-1', 'onboarding-redesign', 'signal', 'Half of new accounts never finish setup', '',
   'Funnel data shows about 50 percent of people who create an account drop off before completing first-run setup, and most never return.',
   '["analytics","activation"]', 'Example', 1700000000000),
  ('seed-2', 'onboarding-redesign', 'signal', 'Support tickets cluster on the import step', '',
   'The biggest cluster of week-one support tickets is about importing existing data. People expect it to be automatic and it is not.',
   '["support","import"]', 'Example', 1700000001000),
  ('seed-3', 'onboarding-redesign', 'concept', 'Time to first value', '',
   'The moment a new user gets something real out of the product for the first time, not just when they finish signup. The thing we want to shorten.',
   '["metric","activation"]', 'Example', 1700000002000),
  ('seed-4', 'onboarding-redesign', 'concept', 'Aha moment', '',
   'The specific action that reliably predicts a user sticking around. We think it is creating and sharing a first artifact, but that is still a hypothesis.',
   '["activation","hypothesis"]', 'Example', 1700000003000),
  ('seed-5', 'onboarding-redesign', 'question', 'What is our real aha moment?', '',
   'We keep assuming it is first-artifact-shared, but we have not tested which early action best predicts retention. This gates most of the redesign.',
   '["research","activation"]', 'Example', 1700000004000),
  ('seed-6', 'onboarding-redesign', 'watch', 'A competitor''s new setup flow', '',
   'A competitor just shipped a notably shorter onboarding. Worth tearing down to see what they cut and whether their activation changed.',
   '["competitor","teardown"]', 'Example', 1700000005000)
ON CONFLICT (id) DO NOTHING;
