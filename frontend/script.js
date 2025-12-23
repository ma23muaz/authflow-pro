class AuthAPI {
    // ✅ FIXED: Removed '/auth' from baseURL
    constructor(baseURL = 'http://localhost:5000/api') {
        this.baseURL = baseURL;
        this.token = localStorage.getItem('token');
    }

    setToken(token) {
        this.token = token;
        localStorage.setItem('token', token);
    }

    clearToken() {
        this.token = null;
        localStorage.removeItem('token');
    }

    async request(endpoint, options = {}) {
        const url = `${this.baseURL}${endpoint}`;
        const headers = {
            'Content-Type': 'application/json',
            ...options.headers
        };

        if (this.token) {
            headers['Authorization'] = `Bearer ${this.token}`;
        }

        console.log('API Request:', url, options.method); // Debug log

        const response = await fetch(url, {
            ...options,
            headers
        });

        const data = await response.json();

        if (!response.ok) {
            throw new Error(data.message || 'Something went wrong');
        }

        return data;
    }

    async register(userData) {
        return this.request('/register', {
            method: 'POST',
            body: JSON.stringify(userData)
        });
    }

    async login(credentials) {
        const data = await this.request('/login', {
            method: 'POST',
            body: JSON.stringify(credentials)
        });

        if (data.success && data.token) {
            this.setToken(data.token);
        }

        return data;
    }

    async getProfile() {
        return this.request('/me');
    }

    async updateProfile(profileData) {
        return this.request('/profile', {
            method: 'PUT',
            body: JSON.stringify(profileData)
        });
    }

    async uploadProfileImage(formData) {
        // ✅ FIXED: Removed '/auth' from URL
        const url = `${this.baseURL}/upload-profile`;
        const headers = {
            'Authorization': `Bearer ${this.token}`
        };

        const response = await fetch(url, {
            method: 'POST',
            headers,
            body: formData
        });

        const data = await response.json();

        if (!response.ok) {
            throw new Error(data.message || 'Something went wrong');
        }

        return data;
    }

    async logout() {
        return this.request('/logout', {
            method: 'POST'
        }).then(data => {
            if (data.success) {
                this.clearToken();
            }
            return data;
        });
    }
}

class AuthUI {
    constructor() {
        this.api = new AuthAPI();
        this.currentUser = null;
        this.init();
    }

    init() {
        this.checkAuthState();
        this.bindEvents();
    }

    async checkAuthState() {
        const token = localStorage.getItem('token');
        const currentPath = window.location.pathname;

        if (token && this.shouldRedirectToDashboard(currentPath)) {
            try {
                const response = await this.api.getProfile();
                this.currentUser = response.user;
                this.redirectToDashboard();
            } catch (error) {
                this.api.clearToken();
                this.showMessage('Session expired. Please login again.', 'error');
            }
        } else if (!token && this.shouldRedirectToLogin(currentPath)) {
            this.redirectToLogin();
        }
    }

    shouldRedirectToDashboard(path) {
        return path.includes('login.html') || path.includes('register.html') || path === '/';
    }

    shouldRedirectToLogin(path) {
        return path.includes('dashboard.html') || path.includes('profile.html');
    }

    bindEvents() {
        // Login form
        const loginForm = document.getElementById('loginForm');
        if (loginForm) {
            loginForm.addEventListener('submit', (e) => this.handleLogin(e));
        }

        // Register form
        const registerForm = document.getElementById('registerForm');
        if (registerForm) {
            registerForm.addEventListener('submit', (e) => this.handleRegister(e));
        }

        // Logout button
        const logoutBtn = document.getElementById('logoutBtn');
        if (logoutBtn) {
            logoutBtn.addEventListener('click', (e) => this.handleLogout(e));
        }

        // Profile dropdown
        const profileImg = document.querySelector('.profile-img');
        const dropdownMenu = document.querySelector('.dropdown-menu');
        if (profileImg && dropdownMenu) {
            profileImg.addEventListener('click', () => {
                dropdownMenu.classList.toggle('show');
            });

            document.addEventListener('click', (e) => {
                if (!profileImg.contains(e.target) && !dropdownMenu.contains(e.target)) {
                    dropdownMenu.classList.remove('show');
                }
            });
        }

        // Update profile form
        const updateProfileForm = document.getElementById('updateProfileForm');
        if (updateProfileForm) {
            updateProfileForm.addEventListener('submit', (e) => this.handleUpdateProfile(e));
        }

        // Profile image upload
        const uploadInput = document.getElementById('profileImage');
        if (uploadInput) {
            uploadInput.addEventListener('change', (e) => this.handleImageUpload(e));
        }
    }

    async handleLogin(e) {
        e.preventDefault();
        
        const email = document.getElementById('email').value;
        const password = document.getElementById('password').value;

        const button = e.target.querySelector('button[type="submit"]');
        const originalText = button.innerHTML;
        button.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Logging in...';
        button.disabled = true;

        try {
            const response = await this.api.login({ email, password });
            
            if (response.success) {
                this.currentUser = response.user;
                this.showMessage('Login successful! Redirecting...', 'success');
                
                setTimeout(() => {
                    window.location.href = 'dashboard.html';
                }, 1500);
            }
        } catch (error) {
            this.showMessage(error.message, 'error');
            button.innerHTML = originalText;
            button.disabled = false;
        }
    }

    async handleRegister(e) {
        e.preventDefault();
        
        const name = document.getElementById('name').value;
        const email = document.getElementById('email').value;
        const password = document.getElementById('password').value;
        const confirmPassword = document.getElementById('confirmPassword').value;

        if (password !== confirmPassword) {
            this.showMessage('Passwords do not match', 'error');
            return;
        }

        const button = e.target.querySelector('button[type="submit"]');
        const originalText = button.innerHTML;
        button.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Creating account...';
        button.disabled = true;

        try {
            const response = await this.api.register({ name, email, password });
            
            if (response.success) {
                this.showMessage('Registration successful! Redirecting to login...', 'success');
                
                setTimeout(() => {
                    window.location.href = 'login.html';
                }, 2000);
            }
        } catch (error) {
            this.showMessage(error.message, 'error');
            button.innerHTML = originalText;
            button.disabled = false;
        }
    }

    async handleLogout(e) {
        e.preventDefault();
        
        try {
            await this.api.logout();
            this.showMessage('Logged out successfully', 'success');
            
            setTimeout(() => {
                window.location.href = 'login.html';
            }, 1000);
        } catch (error) {
            this.showMessage(error.message, 'error');
        }
    }

    async handleUpdateProfile(e) {
        e.preventDefault();
        
        const name = document.getElementById('editName').value;
        const bio = document.getElementById('editBio').value;

        const button = e.target.querySelector('button[type="submit"]');
        const originalText = button.innerHTML;
        button.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Updating...';
        button.disabled = true;

        try {
            const response = await this.api.updateProfile({ name, bio });
            
            if (response.success) {
                this.currentUser = response.user;
                this.updateProfileDisplay();
                this.showMessage('Profile updated successfully!', 'success');
                this.closeModal();
            }
        } catch (error) {
            this.showMessage(error.message, 'error');
        } finally {
            button.innerHTML = originalText;
            button.disabled = false;
        }
    }

    async handleImageUpload(e) {
        const file = e.target.files[0];
        if (!file) return;

        if (!file.type.startsWith('image/')) {
            this.showMessage('Please select an image file', 'error');
            return;
        }

        if (file.size > 5 * 1024 * 1024) {
            this.showMessage('Image size must be less than 5MB', 'error');
            return;
        }

        const formData = new FormData();
        formData.append('profileImage', file);

        try {
            const response = await this.api.uploadProfileImage(formData);
            
            if (response.success) {
                // Update profile image display
                const profileImg = document.querySelector('.profile-avatar, .profile-img');
                if (profileImg) {
                    profileImg.src = `${this.api.baseURL}/uploads/${response.profileImage}?t=${Date.now()}`;
                }
                this.showMessage('Profile image updated successfully!', 'success');
            }
        } catch (error) {
            this.showMessage(error.message, 'error');
        }
    }

    updateProfileDisplay() {
        if (!this.currentUser) return;

        // Update dashboard display
        const userNameElement = document.getElementById('userName');
        if (userNameElement) {
            userNameElement.textContent = this.currentUser.name;
        }

        const userEmailElement = document.getElementById('userEmail');
        if (userEmailElement) {
            userEmailElement.textContent = this.currentUser.email;
        }

        // Update profile page
        const profileNameElement = document.getElementById('profileName');
        if (profileNameElement) {
            profileNameElement.textContent = this.currentUser.name;
        }

        const profileEmailElement = document.getElementById('profileEmail');
        if (profileEmailElement) {
            profileEmailElement.textContent = this.currentUser.email;
        }

        const profileBioElement = document.getElementById('profileBio');
        if (profileBioElement && this.currentUser.bio) {
            profileBioElement.textContent = this.currentUser.bio;
        }

        const profileImageElements = document.querySelectorAll('.profile-avatar, .profile-img');
        profileImageElements.forEach(img => {
            if (this.currentUser.profileImage) {
                img.src = `${this.api.baseURL}/uploads/${this.currentUser.profileImage}`;
            }
        });
    }

    showMessage(message, type = 'info') {
        // Remove existing messages
        const existingMessages = document.querySelectorAll('.message');
        existingMessages.forEach(msg => msg.remove());

        // Create new message element
        const messageDiv = document.createElement('div');
        messageDiv.className = `message ${type}`;
        messageDiv.textContent = message;

        // Add to page
        const container = document.querySelector('.auth-form') || 
                         document.querySelector('.dashboard-content') ||
                         document.querySelector('.profile-body') ||
                         document.body;

        if (container === document.body) {
            messageDiv.style.position = 'fixed';
            messageDiv.style.top = '20px';
            messageDiv.style.right = '20px';
            messageDiv.style.zIndex = '10000';
            messageDiv.style.maxWidth = '300px';
        } else {
            container.insertBefore(messageDiv, container.firstChild);
        }

        // Auto remove after 5 seconds
        setTimeout(() => {
            messageDiv.remove();
        }, 5000);
    }

    redirectToDashboard() {
        window.location.href = 'dashboard.html';
    }

    redirectToLogin() {
        window.location.href = 'login.html';
    }

    openModal(modalId) {
        const modal = document.getElementById(modalId);
        if (modal) {
            modal.classList.add('show');
        }
    }

    closeModal() {
        const modals = document.querySelectorAll('.modal');
        modals.forEach(modal => modal.classList.remove('show'));
    }
}

// Initialize when DOM is loaded
document.addEventListener('DOMContentLoaded', () => {
    window.authUI = new AuthUI();
    
    // Load user profile if on dashboard or profile page
    const path = window.location.pathname;
    if (path.includes('dashboard.html') || path.includes('profile.html')) {
        window.authUI.api.getProfile()
            .then(response => {
                if (response.success) {
                    window.authUI.currentUser = response.user;
                    window.authUI.updateProfileDisplay();
                }
            })
            .catch(error => {
                console.error('Failed to load profile:', error);
            });
    }

    // Close modal buttons
    document.querySelectorAll('.close-modal').forEach(btn => {
        btn.addEventListener('click', () => {
            window.authUI.closeModal();
        });
    });

    // Edit profile button
    const editProfileBtn = document.getElementById('editProfileBtn');
    if (editProfileBtn) {
        editProfileBtn.addEventListener('click', (e) => {
            e.preventDefault();
            if (window.authUI.currentUser) {
                document.getElementById('editName').value = window.authUI.currentUser.name;
                document.getElementById('editBio').value = window.authUI.currentUser.bio || '';
                window.authUI.openModal('editProfileModal');
            }
        });
    }

    // Password toggle functionality
    document.querySelectorAll('.password-toggle').forEach(btn => {
        btn.addEventListener('click', function() {
            const input = this.parentElement.querySelector('input');
            const type = input.getAttribute('type') === 'password' ? 'text' : 'password';
            input.setAttribute('type', type);
            const icon = this.querySelector('i');
            icon.classList.toggle('fa-eye');
            icon.classList.toggle('fa-eye-slash');
        });
    });
});