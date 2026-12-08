import React, { createContext, useContext, useState, useEffect } from 'react';
import { toast } from 'react-toastify';
import { supabase } from '../lib/supabase';
import LoadingSpinner from '../components/LoadingSpinner';

const AuthContext = createContext();

export const useAuth = () => useContext(AuthContext);

const toDemoEmail = (id) => `${id.trim().toLowerCase()}@amisphere.demo`;

const mapProfileToUser = (profile, authUser) => ({
    id: profile.login_id,
    uid: profile.id,
    name: profile.full_name,
    role: profile.role,
    email: profile.email || authUser?.email || '',
    department: profile.department || 'CSE',
    designation: profile.designation || '',
    experience: profile.experience || '',
    course: profile.course || 'Diploma in CS',
    semester: profile.semester || '4th',
    batch: profile.batch || '2024-2027',
    classId: profile.class_id || null,
    subjects: profile.subjects || []
});

export const AuthProvider = ({ children }) => {
    const [user, setUser] = useState(null);
    const [initializing, setInitializing] = useState(true);

    const fetchUserProfile = async (authUser) => {
        if (!authUser) return null;
        const { data: profile, error } = await supabase
            .from('profiles')
            .select('*')
            .eq('id', authUser.id)
            .single();

        if (error || !profile) {
            console.error('Failed to load user profile:', error?.message);
            return null;
        }
        return mapProfileToUser(profile, authUser);
    };

    useEffect(() => {
        let active = true;

        const initAuth = async () => {
            try {
                const { data: { session }, error } = await supabase.auth.getSession();
                if (error) {
                    console.error('Auth session check failed:', error.message);
                }
                if (session?.user && active) {
                    const mapped = await fetchUserProfile(session.user);
                    if (active) setUser(mapped);
                }
            } finally {
                if (active) setInitializing(false);
            }
        };

        initAuth();

        const { data: { subscription } } = supabase.auth.onAuthStateChange(
            async (event, session) => {
                if (!active) return;
                if (event === 'SIGNED_OUT' || !session?.user) {
                    setUser(null);
                    return;
                }
                if (event === 'SIGNED_IN' || event === 'TOKEN_REFRESHED') {
                    const mapped = await fetchUserProfile(session.user);
                    if (active && mapped) setUser(mapped);
                }
            }
        );

        return () => {
            active = false;
            subscription.unsubscribe();
        };
    }, []);

    const login = async (id, password, role) => {
        const cleanId = (id || '').trim();
        if (!cleanId || !password) return false;

        const toastId = toast.loading('Signing in...');
        try {
            const email = toDemoEmail(cleanId);
            const { data: authData, error: authError } = await supabase.auth.signInWithPassword({
                email,
                password
            });

            if (authError || !authData?.user) {
                toast.update(toastId, {
                    render: authError?.message || 'Invalid credentials.',
                    type: 'error',
                    isLoading: false,
                    autoClose: 3000
                });
                return false;
            }

            const mapped = await fetchUserProfile(authData.user);
            if (!mapped) {
                await supabase.auth.signOut();
                toast.update(toastId, {
                    render: 'User profile not found in database.',
                    type: 'error',
                    isLoading: false,
                    autoClose: 3000
                });
                return false;
            }

            if (role && mapped.role !== role) {
                await supabase.auth.signOut();
                toast.update(toastId, {
                    render: `This account is registered as ${mapped.role}, not ${role}.`,
                    type: 'error',
                    isLoading: false,
                    autoClose: 3000
                });
                return false;
            }

            setUser(mapped);
            toast.update(toastId, {
                render: `Welcome, ${mapped.name}!`,
                type: 'success',
                isLoading: false,
                autoClose: 2000
            });
            return true;
        } catch (err) {
            console.error('Login error:', err);
            toast.update(toastId, {
                render: err.message || 'Login failed.',
                type: 'error',
                isLoading: false,
                autoClose: 3000
            });
            return false;
        }
    };

    const logout = async () => {
        setUser(null);
        const { error } = await supabase.auth.signOut();
        if (error) {
            toast.error(`Logout error: ${error.message}`);
        }
    };

    if (initializing) {
        return (
            <div className="min-h-screen bg-dark-950 flex items-center justify-center">
                <LoadingSpinner text="Loading Amisphere..." />
            </div>
        );
    }

    return (
        <AuthContext.Provider value={{ user, login, logout }}>
            {children}
        </AuthContext.Provider>
    );
};
