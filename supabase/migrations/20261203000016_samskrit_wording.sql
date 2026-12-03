-- 0016 Wording: the English word "Sanskrit" becomes "Samskrit" in text members and visitors read (owner request, 3 Dec 2026).
-- Data only. Devanagari text, slugs, web addresses (external_url) and stored test-attempt history are not changed.
-- Word-boundary match (\m … \M), case-sensitive, so identifiers such as "title_sanskrit" or URLs are never touched.

update public.chapters set title = regexp_replace(title, '\mSanskrit\M', 'Samskrit', 'g') where title ~ '\mSanskrit\M';
update public.chapters set description = regexp_replace(description, '\mSanskrit\M', 'Samskrit', 'g') where description ~ '\mSanskrit\M';
update public.questions set prompt = regexp_replace(prompt, '\mSanskrit\M', 'Samskrit', 'g') where prompt ~ '\mSanskrit\M';
update public.questions set options = regexp_replace(options::text, '\mSanskrit\M', 'Samskrit', 'g')::jsonb where options::text ~ '\mSanskrit\M';
update public.question_keys set explanation = regexp_replace(explanation, '\mSanskrit\M', 'Samskrit', 'g') where explanation ~ '\mSanskrit\M';
update public.faqs set question = regexp_replace(question, '\mSanskrit\M', 'Samskrit', 'g') where question ~ '\mSanskrit\M';
update public.faqs set answer = regexp_replace(answer, '\mSanskrit\M', 'Samskrit', 'g') where answer ~ '\mSanskrit\M';
update public.badges set name = regexp_replace(name, '\mSanskrit\M', 'Samskrit', 'g') where name ~ '\mSanskrit\M';
update public.badges set description = regexp_replace(description, '\mSanskrit\M', 'Samskrit', 'g') where description ~ '\mSanskrit\M';
update public.video_lessons set title = regexp_replace(title, '\mSanskrit\M', 'Samskrit', 'g') where title ~ '\mSanskrit\M';
update public.video_lessons set description = regexp_replace(description, '\mSanskrit\M', 'Samskrit', 'g') where description ~ '\mSanskrit\M';
update public.programmes set name = regexp_replace(name, '\mSanskrit\M', 'Samskrit', 'g') where name ~ '\mSanskrit\M';
update public.programmes set short_description = regexp_replace(short_description, '\mSanskrit\M', 'Samskrit', 'g') where short_description ~ '\mSanskrit\M';
update public.programmes set description = regexp_replace(description, '\mSanskrit\M', 'Samskrit', 'g') where description ~ '\mSanskrit\M';
update public.programmes p set highlights = (select array_agg(regexp_replace(h, '\mSanskrit\M', 'Samskrit', 'g') order by o) from unnest(p.highlights) with ordinality as x(h, o))
  where array_to_string(p.highlights, ' ') ~ '\mSanskrit\M';
update public.chapter_materials set title = regexp_replace(title, '\mSanskrit\M', 'Samskrit', 'g') where title ~ '\mSanskrit\M';
update public.chapter_materials set description = regexp_replace(description, '\mSanskrit\M', 'Samskrit', 'g') where description ~ '\mSanskrit\M';
