-- Amisphere Supabase Schema & Row Level Security
-- Run this script in the Supabase SQL Editor (or via Supabase CLI).

-- Enable pgcrypto / uuid generation if not already enabled
CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- 1. Profiles (linked 1:1 to auth.users)
CREATE TABLE IF NOT EXISTS public.profiles (
    id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
    login_id text UNIQUE NOT NULL,
    role text NOT NULL CHECK (role IN ('student', 'teacher', 'hod')),
    full_name text NOT NULL,
    email text,
    department text DEFAULT 'CSE',
    designation text,
    experience text,
    course text,
    semester text,
    batch text,
    class_id text,
    subjects text[] DEFAULT '{}',
    created_at timestamptz NOT NULL DEFAULT now()
);

-- 2. Classes
CREATE TABLE IF NOT EXISTS public.classes (
    id text PRIMARY KEY,
    name text NOT NULL,
    subject text NOT NULL,
    schedule_time text,
    room text,
    teacher_id uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
    created_at timestamptz NOT NULL DEFAULT now()
);

-- Add FK from profiles.class_id -> classes.id (nullable for teachers/HOD)
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint WHERE conname = 'profiles_class_id_fkey'
    ) THEN
        ALTER TABLE public.profiles
            ADD CONSTRAINT profiles_class_id_fkey
            FOREIGN KEY (class_id) REFERENCES public.classes(id) ON DELETE SET NULL;
    END IF;
END $$;

-- 3. Attendance (unique per class + date + student)
CREATE TABLE IF NOT EXISTS public.attendance (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    class_id text NOT NULL REFERENCES public.classes(id) ON DELETE CASCADE,
    date date NOT NULL,
    student_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    status text NOT NULL CHECK (status IN ('Present', 'Absent')),
    marked_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
    created_at timestamptz NOT NULL DEFAULT now(),
    UNIQUE (class_id, date, student_id)
);

-- 4. Notices
CREATE TABLE IF NOT EXISTS public.notices (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    title text NOT NULL,
    content text NOT NULL,
    target_classes text[] NOT NULL DEFAULT '{}',
    author_id uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
    created_at timestamptz NOT NULL DEFAULT now()
);

-- 5. Notes
CREATE TABLE IF NOT EXISTS public.notes (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    subject text NOT NULL,
    topic text NOT NULL,
    content jsonb NOT NULL,
    file_url text,
    is_published boolean NOT NULL DEFAULT false,
    author_id uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
    created_at timestamptz NOT NULL DEFAULT now()
);

-- 6. Marks
CREATE TABLE IF NOT EXISTS public.marks (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    class_id text NOT NULL REFERENCES public.classes(id) ON DELETE CASCADE,
    exam_id text NOT NULL,
    student_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    marks numeric NOT NULL,
    updated_at timestamptz NOT NULL DEFAULT now(),
    UNIQUE (class_id, exam_id, student_id)
);

-- 7. Exams
CREATE TABLE IF NOT EXISTS public.exams (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    subject text NOT NULL,
    date text NOT NULL,
    time text NOT NULL,
    room text NOT NULL,
    is_published boolean NOT NULL DEFAULT false,
    created_at timestamptz NOT NULL DEFAULT now()
);

-- 8. Student -> Teacher -> HOD Requests
CREATE TABLE IF NOT EXISTS public.requests (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    student_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    teacher_id uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
    type text NOT NULL,
    message text NOT NULL,
    status text NOT NULL DEFAULT 'Pending Teacher' CHECK (status IN ('Pending Teacher', 'Pending HOD', 'Approved', 'Rejected')),
    teacher_comment text DEFAULT '',
    hod_comment text DEFAULT '',
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now()
);

-- 9. Teacher -> HOD Requests
CREATE TABLE IF NOT EXISTS public.hod_requests (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    teacher_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    type text NOT NULL DEFAULT 'General',
    message text NOT NULL,
    status text NOT NULL DEFAULT 'Pending',
    created_at timestamptz NOT NULL DEFAULT now()
);

-- 10. Timetable
CREATE TABLE IF NOT EXISTS public.timetable (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    day text NOT NULL,
    time text NOT NULL,
    subject text NOT NULL,
    class_id text NOT NULL REFERENCES public.classes(id) ON DELETE CASCADE,
    room text NOT NULL
);

-- ============================================================================
-- Helper Functions (SECURITY DEFINER to avoid recursive RLS lookups)
-- ============================================================================
CREATE OR REPLACE FUNCTION public.get_my_role()
RETURNS text
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
    SELECT role FROM public.profiles WHERE id = auth.uid();
$$;

CREATE OR REPLACE FUNCTION public.get_my_class_id()
RETURNS text
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
    SELECT class_id FROM public.profiles WHERE id = auth.uid();
$$;

-- ============================================================================
-- Enable Row Level Security on Every Table
-- ============================================================================
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.classes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.attendance ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notices ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.marks ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.exams ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.hod_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.timetable ENABLE ROW LEVEL SECURITY;

-- ============================================================================
-- RLS Policies
-- ============================================================================

-- PROFILES
DROP POLICY IF EXISTS "Authenticated users read profiles" ON public.profiles;
CREATE POLICY "Authenticated users read profiles"
    ON public.profiles FOR SELECT
    TO authenticated
    USING (true);

DROP POLICY IF EXISTS "Users update own profile" ON public.profiles;
CREATE POLICY "Users update own profile"
    ON public.profiles FOR UPDATE
    TO authenticated
    USING (auth.uid() = id)
    WITH CHECK (auth.uid() = id);

-- CLASSES
DROP POLICY IF EXISTS "Read classes by role" ON public.classes;
CREATE POLICY "Read classes by role"
    ON public.classes FOR SELECT
    TO authenticated
    USING (
        public.get_my_role() = 'hod'
        OR teacher_id = auth.uid()
        OR (public.get_my_role() = 'student' AND id = public.get_my_class_id())
    );

DROP POLICY IF EXISTS "HOD and teachers manage own classes" ON public.classes;
CREATE POLICY "HOD and teachers manage own classes"
    ON public.classes FOR ALL
    TO authenticated
    USING (
        public.get_my_role() = 'hod'
        OR teacher_id = auth.uid()
    )
    WITH CHECK (
        public.get_my_role() = 'hod'
        OR teacher_id = auth.uid()
    );

-- ATTENDANCE
DROP POLICY IF EXISTS "Read attendance by role" ON public.attendance;
CREATE POLICY "Read attendance by role"
    ON public.attendance FOR SELECT
    TO authenticated
    USING (
        public.get_my_role() = 'hod'
        OR (public.get_my_role() = 'student' AND student_id = auth.uid())
        OR (
            public.get_my_role() = 'teacher'
            AND EXISTS (
                SELECT 1 FROM public.classes c
                WHERE c.id = attendance.class_id AND c.teacher_id = auth.uid()
            )
        )
    );

DROP POLICY IF EXISTS "Teachers and HOD write attendance" ON public.attendance;
CREATE POLICY "Teachers and HOD write attendance"
    ON public.attendance FOR INSERT
    TO authenticated
    WITH CHECK (
        public.get_my_role() = 'hod'
        OR (
            public.get_my_role() = 'teacher'
            AND EXISTS (
                SELECT 1 FROM public.classes c
                WHERE c.id = attendance.class_id AND c.teacher_id = auth.uid()
            )
        )
    );

DROP POLICY IF EXISTS "Teachers and HOD update attendance" ON public.attendance;
CREATE POLICY "Teachers and HOD update attendance"
    ON public.attendance FOR UPDATE
    TO authenticated
    USING (
        public.get_my_role() = 'hod'
        OR (
            public.get_my_role() = 'teacher'
            AND EXISTS (
                SELECT 1 FROM public.classes c
                WHERE c.id = attendance.class_id AND c.teacher_id = auth.uid()
            )
        )
    )
    WITH CHECK (
        public.get_my_role() = 'hod'
        OR (
            public.get_my_role() = 'teacher'
            AND EXISTS (
                SELECT 1 FROM public.classes c
                WHERE c.id = attendance.class_id AND c.teacher_id = auth.uid()
            )
        )
    );

-- NOTICES
DROP POLICY IF EXISTS "Read notices by role" ON public.notices;
CREATE POLICY "Read notices by role"
    ON public.notices FOR SELECT
    TO authenticated
    USING (
        public.get_my_role() = 'hod'
        OR (
            public.get_my_role() = 'teacher'
            AND (
                author_id = auth.uid()
                OR 'ALL' = ANY(notices.target_classes)
                OR EXISTS (
                    SELECT 1 FROM public.classes c
                    WHERE c.teacher_id = auth.uid() AND c.id = ANY(notices.target_classes)
                )
            )
        )
        OR (
            public.get_my_role() = 'student'
            AND (public.get_my_class_id() = ANY(notices.target_classes) OR 'ALL' = ANY(notices.target_classes))
        )
    );

DROP POLICY IF EXISTS "Teachers and HOD insert notices" ON public.notices;
CREATE POLICY "Teachers and HOD insert notices"
    ON public.notices FOR INSERT
    TO authenticated
    WITH CHECK (
        public.get_my_role() = 'hod'
        OR (public.get_my_role() = 'teacher' AND author_id = auth.uid())
    );

DROP POLICY IF EXISTS "Teachers and HOD update own notices" ON public.notices;
CREATE POLICY "Teachers and HOD update own notices"
    ON public.notices FOR UPDATE
    TO authenticated
    USING (public.get_my_role() = 'hod' OR author_id = auth.uid())
    WITH CHECK (public.get_my_role() = 'hod' OR author_id = auth.uid());

DROP POLICY IF EXISTS "Teachers and HOD delete own notices" ON public.notices;
CREATE POLICY "Teachers and HOD delete own notices"
    ON public.notices FOR DELETE
    TO authenticated
    USING (public.get_my_role() = 'hod' OR author_id = auth.uid());

-- NOTES
DROP POLICY IF EXISTS "Read notes by role" ON public.notes;
CREATE POLICY "Read notes by role"
    ON public.notes FOR SELECT
    TO authenticated
    USING (
        public.get_my_role() = 'hod'
        OR (public.get_my_role() = 'teacher' AND author_id = auth.uid())
        OR (public.get_my_role() = 'student' AND is_published = true)
    );

DROP POLICY IF EXISTS "Teachers and HOD write notes" ON public.notes;
CREATE POLICY "Teachers and HOD write notes"
    ON public.notes FOR INSERT
    TO authenticated
    WITH CHECK (
        public.get_my_role() = 'hod'
        OR (public.get_my_role() = 'teacher' AND author_id = auth.uid())
    );

DROP POLICY IF EXISTS "Teachers and HOD update notes" ON public.notes;
CREATE POLICY "Teachers and HOD update notes"
    ON public.notes FOR UPDATE
    TO authenticated
    USING (public.get_my_role() = 'hod' OR author_id = auth.uid())
    WITH CHECK (public.get_my_role() = 'hod' OR author_id = auth.uid());

DROP POLICY IF EXISTS "Teachers and HOD delete notes" ON public.notes;
CREATE POLICY "Teachers and HOD delete notes"
    ON public.notes FOR DELETE
    TO authenticated
    USING (public.get_my_role() = 'hod' OR author_id = auth.uid());

-- MARKS
DROP POLICY IF EXISTS "Read marks by role" ON public.marks;
CREATE POLICY "Read marks by role"
    ON public.marks FOR SELECT
    TO authenticated
    USING (
        public.get_my_role() = 'hod'
        OR (public.get_my_role() = 'student' AND student_id = auth.uid())
        OR (
            public.get_my_role() = 'teacher'
            AND EXISTS (
                SELECT 1 FROM public.classes c
                WHERE c.id = marks.class_id AND c.teacher_id = auth.uid()
            )
        )
    );

DROP POLICY IF EXISTS "Teachers and HOD write marks" ON public.marks;
CREATE POLICY "Teachers and HOD write marks"
    ON public.marks FOR INSERT
    TO authenticated
    WITH CHECK (
        public.get_my_role() = 'hod'
        OR (
            public.get_my_role() = 'teacher'
            AND EXISTS (
                SELECT 1 FROM public.classes c
                WHERE c.id = marks.class_id AND c.teacher_id = auth.uid()
            )
        )
    );

DROP POLICY IF EXISTS "Teachers and HOD update marks" ON public.marks;
CREATE POLICY "Teachers and HOD update marks"
    ON public.marks FOR UPDATE
    TO authenticated
    USING (
        public.get_my_role() = 'hod'
        OR (
            public.get_my_role() = 'teacher'
            AND EXISTS (
                SELECT 1 FROM public.classes c
                WHERE c.id = marks.class_id AND c.teacher_id = auth.uid()
            )
        )
    )
    WITH CHECK (
        public.get_my_role() = 'hod'
        OR (
            public.get_my_role() = 'teacher'
            AND EXISTS (
                SELECT 1 FROM public.classes c
                WHERE c.id = marks.class_id AND c.teacher_id = auth.uid()
            )
        )
    );

-- EXAMS
DROP POLICY IF EXISTS "Read exams by role" ON public.exams;
CREATE POLICY "Read exams by role"
    ON public.exams FOR SELECT
    TO authenticated
    USING (
        public.get_my_role() IN ('hod', 'teacher')
        OR (public.get_my_role() = 'student' AND is_published = true)
    );

DROP POLICY IF EXISTS "HOD and teachers manage exams" ON public.exams;
CREATE POLICY "HOD and teachers manage exams"
    ON public.exams FOR ALL
    TO authenticated
    USING (public.get_my_role() IN ('hod', 'teacher'))
    WITH CHECK (public.get_my_role() IN ('hod', 'teacher'));

-- REQUESTS (student -> teacher -> HOD)
DROP POLICY IF EXISTS "Read requests by role" ON public.requests;
CREATE POLICY "Read requests by role"
    ON public.requests FOR SELECT
    TO authenticated
    USING (
        public.get_my_role() = 'hod'
        OR (public.get_my_role() = 'student' AND student_id = auth.uid())
        OR (
            public.get_my_role() = 'teacher'
            AND (teacher_id = auth.uid() OR teacher_id IS NULL)
        )
    );

DROP POLICY IF EXISTS "Students insert own requests" ON public.requests;
CREATE POLICY "Students insert own requests"
    ON public.requests FOR INSERT
    TO authenticated
    WITH CHECK (
        public.get_my_role() = 'student'
        AND student_id = auth.uid()
    );

DROP POLICY IF EXISTS "Teachers and HOD update requests" ON public.requests;
CREATE POLICY "Teachers and HOD update requests"
    ON public.requests FOR UPDATE
    TO authenticated
    USING (
        public.get_my_role() = 'hod'
        OR (
            public.get_my_role() = 'teacher'
            AND (teacher_id = auth.uid() OR teacher_id IS NULL)
        )
    )
    WITH CHECK (
        public.get_my_role() = 'hod'
        OR (
            public.get_my_role() = 'teacher'
            AND (teacher_id = auth.uid() OR teacher_id IS NULL)
        )
    );

-- HOD_REQUESTS (teacher -> HOD)
DROP POLICY IF EXISTS "Read hod_requests by role" ON public.hod_requests;
CREATE POLICY "Read hod_requests by role"
    ON public.hod_requests FOR SELECT
    TO authenticated
    USING (
        public.get_my_role() = 'hod'
        OR (public.get_my_role() = 'teacher' AND teacher_id = auth.uid())
    );

DROP POLICY IF EXISTS "Teachers insert hod_requests" ON public.hod_requests;
CREATE POLICY "Teachers insert hod_requests"
    ON public.hod_requests FOR INSERT
    TO authenticated
    WITH CHECK (
        public.get_my_role() = 'teacher'
        AND teacher_id = auth.uid()
    );

DROP POLICY IF EXISTS "HOD updates hod_requests" ON public.hod_requests;
CREATE POLICY "HOD updates hod_requests"
    ON public.hod_requests FOR UPDATE
    TO authenticated
    USING (public.get_my_role() = 'hod')
    WITH CHECK (public.get_my_role() = 'hod');

-- TIMETABLE
DROP POLICY IF EXISTS "Read timetable by role" ON public.timetable;
CREATE POLICY "Read timetable by role"
    ON public.timetable FOR SELECT
    TO authenticated
    USING (
        public.get_my_role() = 'hod'
        OR (
            public.get_my_role() = 'teacher'
            AND EXISTS (
                SELECT 1 FROM public.classes c
                WHERE c.id = timetable.class_id AND c.teacher_id = auth.uid()
            )
        )
        OR (public.get_my_role() = 'student' AND class_id = public.get_my_class_id())
    );

DROP POLICY IF EXISTS "Teachers and HOD write timetable" ON public.timetable;
CREATE POLICY "Teachers and HOD write timetable"
    ON public.timetable FOR ALL
    TO authenticated
    USING (
        public.get_my_role() = 'hod'
        OR (
            public.get_my_role() = 'teacher'
            AND EXISTS (
                SELECT 1 FROM public.classes c
                WHERE c.id = timetable.class_id AND c.teacher_id = auth.uid()
            )
        )
    )
    WITH CHECK (
        public.get_my_role() = 'hod'
        OR (
            public.get_my_role() = 'teacher'
            AND EXISTS (
                SELECT 1 FROM public.classes c
                WHERE c.id = timetable.class_id AND c.teacher_id = auth.uid()
            )
        )
    );

-- ============================================================================
-- Enable Supabase Realtime publication for live cross-session updates
-- ============================================================================
DO $$
DECLARE
    tbl text;
BEGIN
    FOREACH tbl IN ARRAY ARRAY[
        'attendance', 'notices', 'notes', 'marks', 'exams', 'requests', 'hod_requests', 'timetable', 'classes'
    ]
    LOOP
        BEGIN
            EXECUTE format('ALTER PUBLICATION supabase_realtime ADD TABLE public.%I', tbl);
        EXCEPTION WHEN duplicate_object THEN
            NULL;
        END;
    END LOOP;
END $$;

-- ============================================================================
-- RPC: Reset Demo Data (HOD001 only, runs server-side with SECURITY DEFINER)
-- ============================================================================
CREATE OR REPLACE FUNCTION public.reset_demo_data()
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    caller_login_id text;
BEGIN
    SELECT login_id INTO caller_login_id
    FROM public.profiles
    WHERE id = auth.uid();

    IF caller_login_id IS DISTINCT FROM 'HOD001' THEN
        RAISE EXCEPTION 'Only HOD001 can reset demo data';
    END IF;

    DELETE FROM public.attendance;
    DELETE FROM public.marks;
    DELETE FROM public.notices;
    DELETE FROM public.notes;
    DELETE FROM public.requests;
    DELETE FROM public.hod_requests;

    DELETE FROM public.exams
    WHERE id NOT IN (
        '00000000-0000-4000-8000-000000000201',
        '00000000-0000-4000-8000-000000000202',
        '00000000-0000-4000-8000-000000000203'
    );

    INSERT INTO public.exams (id, subject, date, time, room, is_published)
    VALUES
        ('00000000-0000-4000-8000-000000000201', 'Data Structures', '2027-01-18', '10:00 AM', 'Exam Hall A', true),
        ('00000000-0000-4000-8000-000000000202', 'Web Technologies', '2027-01-25', '10:00 AM', 'Exam Hall B', true),
        ('00000000-0000-4000-8000-000000000203', 'Java Programming', '2027-02-04', '02:00 PM', 'Exam Hall A', true),
        ('00000000-0000-4000-8000-000000000204', 'Python Programming', '2027-02-15', '10:00 AM', 'Exam Hall C', true),
        ('00000000-0000-4000-8000-000000000205', 'Database Management Systems', '2027-03-02', '02:00 PM', 'Exam Hall B', false)
    ON CONFLICT (id) DO UPDATE SET
        subject = EXCLUDED.subject,
        date = EXCLUDED.date,
        time = EXCLUDED.time,
        room = EXCLUDED.room,
        is_published = EXCLUDED.is_published;
END;
$$;

REVOKE ALL ON FUNCTION public.reset_demo_data() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.reset_demo_data() TO authenticated;

-- ============================================================================
-- Daily AI Note Generation Quota (max 10/day per teacher, written by Edge Function)
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.note_generations (
    teacher_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    day date NOT NULL DEFAULT CURRENT_DATE,
    count integer NOT NULL DEFAULT 0,
    PRIMARY KEY (teacher_id, day)
);

ALTER TABLE public.note_generations ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Teachers read own AI usage" ON public.note_generations;
CREATE POLICY "Teachers read own AI usage"
    ON public.note_generations FOR SELECT
    TO authenticated
    USING (teacher_id = auth.uid());
