-- Rollback 0016 (wording): turns "Samskrit" back into "Sanskrit" in the same columns.
-- Note: this also reverts any "Samskrit" an admin typed after 0016.
update public.chapters set title = regexp_replace(title, '\mSamskrit\M', 'Sanskrit', 'g') where title ~ '\mSamskrit\M';
update public.chapters set description = regexp_replace(description, '\mSamskrit\M', 'Sanskrit', 'g') where description ~ '\mSamskrit\M';
update public.questions set prompt = regexp_replace(prompt, '\mSamskrit\M', 'Sanskrit', 'g') where prompt ~ '\mSamskrit\M';
update public.questions set options = regexp_replace(options::text, '\mSamskrit\M', 'Sanskrit', 'g')::jsonb where options::text ~ '\mSamskrit\M';
update public.question_keys set explanation = regexp_replace(explanation, '\mSamskrit\M', 'Sanskrit', 'g') where explanation ~ '\mSamskrit\M';
update public.faqs set question = regexp_replace(question, '\mSamskrit\M', 'Sanskrit', 'g') where question ~ '\mSamskrit\M';
update public.faqs set answer = regexp_replace(answer, '\mSamskrit\M', 'Sanskrit', 'g') where answer ~ '\mSamskrit\M';
update public.badges set name = regexp_replace(name, '\mSamskrit\M', 'Sanskrit', 'g') where name ~ '\mSamskrit\M';
update public.badges set description = regexp_replace(description, '\mSamskrit\M', 'Sanskrit', 'g') where description ~ '\mSamskrit\M';
update public.video_lessons set title = regexp_replace(title, '\mSamskrit\M', 'Sanskrit', 'g') where title ~ '\mSamskrit\M';
update public.video_lessons set description = regexp_replace(description, '\mSamskrit\M', 'Sanskrit', 'g') where description ~ '\mSamskrit\M';
update public.programmes set name = regexp_replace(name, '\mSamskrit\M', 'Sanskrit', 'g') where name ~ '\mSamskrit\M';
update public.programmes set short_description = regexp_replace(short_description, '\mSamskrit\M', 'Sanskrit', 'g') where short_description ~ '\mSamskrit\M';
update public.programmes set description = regexp_replace(description, '\mSamskrit\M', 'Sanskrit', 'g') where description ~ '\mSamskrit\M';
update public.programmes p set highlights = (select array_agg(regexp_replace(h, '\mSamskrit\M', 'Sanskrit', 'g') order by o) from unnest(p.highlights) with ordinality as x(h, o))
  where array_to_string(p.highlights, ' ') ~ '\mSamskrit\M';
update public.chapter_materials set title = regexp_replace(title, '\mSamskrit\M', 'Sanskrit', 'g') where title ~ '\mSamskrit\M';
update public.chapter_materials set description = regexp_replace(description, '\mSamskrit\M', 'Sanskrit', 'g') where description ~ '\mSamskrit\M';
