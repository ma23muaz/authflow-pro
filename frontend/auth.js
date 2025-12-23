class AuthAPI {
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

        console.log('API Request:', url, options.method);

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

    // ✅ Google OAuth Login
    async loginWithGoogle() {
        return new Promise((resolve) => {
            // Create Google OAuth popup
            const width = 500;
            const height = 600;
            const left = window.screenX + (window.outerWidth - width) / 2;
            const top = window.screenY + (window.outerHeight - height) / 2.5;
            
            const popup = window.open(
                '',
                'Google Login',
                `width=${width},height=${height},left=${left},top=${top}`
            );
            
            // Listen for message from popup
            window.addEventListener('message', async (event) => {
                if (event.origin !== window.location.origin) return;
                
                if (event.data.type === 'GOOGLE_OAUTH_SUCCESS') {
                    popup.close();
                    
                    try {
                        // Send token to backend
                        const response = await fetch(`${this.baseURL}/auth/google`, {
                            method: 'POST',
                            headers: { 'Content-Type': 'application/json' },
                            body: JSON.stringify({
                                accessToken: event.data.accessToken
                            })
                        });
                        
                        const data = await response.json();
                        
                        if (data.success && data.token) {
                            this.setToken(data.token);
                            resolve({ success: true, user: data.user });
                        } else {
                            resolve({ success: false, message: data.message });
                        }
                    } catch (error) {
                        resolve({ success: false, message: error.message });
                    }
                }
                
                if (event.data.type === 'GOOGLE_OAUTH_ERROR') {
                    popup.close();
                    resolve({ success: false, message: event.data.error });
                }
            }, { once: true });
            
            // Load Google OAuth page in popup
            const redirectUrl = encodeURIComponent(window.location.origin);
            popup.location.href = `http://localhost:5000/oauth/google.html?redirect=${redirectUrl}`;
        });
    }

    // ✅ GitHub OAuth Login
    async loginWithGitHub() {
        return new Promise((resolve) => {
            const width = 500;
            const height = 600;
            const left = window.screenX + (window.outerWidth - width) / 2;
            const top = window.screenY + (window.outerHeight - height) / 2.5;
            
            const popup = window.open(
                '',
                'GitHub Login',
                `width=${width},height=${height},left=${left},top=${top}`
            );
            
            // Listen for message from popup
            window.addEventListener('message', async (event) => {
                if (event.origin !== window.location.origin) return;
                
                if (event.data.type === 'GITHUB_OAUTH_SUCCESS') {
                    popup.close();
                    
                    try {
                        // Send code to backend
                        const response = await fetch(`${this.baseURL}/auth/github`, {
                            method: 'POST',
                            headers: { 'Content-Type': 'application/json' },
                            body: JSON.stringify({
                                code: event.data.code
                            })
                        });
                        
                        const data = await response.json();
                        
                        if (data.success && data.token) {
                            this.setToken(data.token);
                            resolve({ success: true, user: data.user });
                        } else {
                            resolve({ success: false, message: data.message });
                        }
                    } catch (error) {
                        resolve({ success: false, message: error.message });
                    }
                }
                
                if (event.data.type === 'GITHUB_OAUTH_ERROR') {
                    popup.close();
                    resolve({ success: false, message: event.data.error });
                }
            }, { once: true });
            
            // Load GitHub OAuth page in popup
            const redirectUrl = encodeURIComponent(window.location.origin);
            popup.location.href = `http://localhost:5000/oauth/github.html?redirect=${redirectUrl}`;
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
        this.bindOAuthEvents();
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

    // ✅ OAuth Event Bindings
    bindOAuthEvents() {
        // Google Login Button
        const googleLoginBtn = document.getElementById('googleLogin');
        if (googleLoginBtn) {
            googleLoginBtn.addEventListener('click', (e) => this.handleGoogleLogin(e));
        }
        
        // GitHub Login Button
        const githubLoginBtn = document.getElementById('githubLogin');
        if (githubLoginBtn) {
            githubLoginBtn.addEventListener('click', (e) => this.handleGitHubLogin(e));
        }
    }

    // ✅ Google OAuth Handler
    async handleGoogleLogin(e) {
        e.preventDefault();
        const button = e.target.closest('button');
        const originalContent = button.innerHTML;
        
        button.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Connecting to Google...';
        button.disabled = true;
        
        try {
            const result = await this.api.loginWithGoogle();
            
            if (result.success) {
                this.currentUser = result.user;
                this.showMessage('✅ Google login successful!', 'success');
                
                setTimeout(() => {
                    window.location.href = 'dashboard.html';
                }, 1500);
            } else {
                this.showMessage(result.message || 'Google login failed', 'error');
                button.innerHTML = originalContent;
                button.disabled = false;
            }
        } catch (error) {
            this.showMessage('Google login failed: ' + error.message, 'error');
            button.innerHTML = originalContent;
            button.disabled = false;
        }
    }
    
    // ✅ GitHub OAuth Handler
    async handleGitHubLogin(e) {
        e.preventDefault();
        const button = e.target.closest('button');
        const originalContent = button.innerHTML;
        
        button.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Connecting to GitHub...';
        button.disabled = true;
        
        try {
            const result = await this.api.loginWithGitHub();
            
            if (result.success) {
                this.currentUser = result.user;
                this.showMessage('✅ GitHub login successful!', 'success');
                
                setTimeout(() => {
                    window.location.href = 'dashboard.html';
                }, 1500);
            } else {
                this.showMessage(result.message || 'GitHub login failed', 'error');
                button.innerHTML = originalContent;
                button.disabled = false;
            }
        } catch (error) {
            this.showMessage('GitHub login failed: ' + error.message, 'error');
            button.innerHTML = originalContent;
            button.disabled = false;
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
        messageDiv.innerHTML = `
            <i class="fas ${type === 'success' ? 'fa-check-circle' : type === 'error' ? 'fa-exclamation-circle' : 'fa-info-circle'}"></i>
            <span>${message}</span>
        `;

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
            messageDiv.style.padding = '1rem';
            messageDiv.style.borderRadius = '8px';
            messageDiv.style.boxShadow = '0 4px 12px rgba(0,0,0,0.15)';
            messageDiv.style.display = 'flex';
            messageDiv.style.alignItems = 'center';
            messageDiv.style.gap = '0.5rem';
            messageDiv.style.animation = 'slideIn 0.3s ease';
        } else {
            container.insertBefore(messageDiv, container.firstChild);
        }

        // Auto remove after 5 seconds
        setTimeout(() => {
            if (messageDiv.parentNode) {
                messageDiv.style.animation = 'slideOut 0.3s ease';
                setTimeout(() => messageDiv.remove(), 300);
            }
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
            document.body.style.overflow = 'hidden';
        }
    }

    closeModal() {
        const modals = document.querySelectorAll('.modal');
        modals.forEach(modal => {
            modal.classList.remove('show');
        });
        document.body.style.overflow = 'auto';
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
                if (error.message.includes('401')) {
                    window.authUI.api.clearToken();
                    window.location.href = 'login.html';
                }
            });
    }

    // Close modal buttons
    document.querySelectorAll('.close-modal, .modal-overlay').forEach(btn => {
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

    // OAuth provider status check
    if (document.getElementById('googleLogin') || document.getElementById('githubLogin')) {
        fetch('http://localhost:5000/api/auth/status')
            .then(response => response.json())
            .then(data => {
                if (data.success) {
                    const googleBtn = document.getElementById('googleLogin');
                    const githubBtn = document.getElementById('githubLogin');
                    
                    if (googleBtn && !data.providers.google) {
                        googleBtn.style.display = 'none';
                    }
                    
                    if (githubBtn && !data.providers.github) {
                        githubBtn.style.display = 'none';
                    }
                }
            })
            .catch(error => {
                console.log('OAuth status check failed:', error);
            });
    }
});

// Add CSS animations
const style = document.createElement('style');
style.textContent = `
    @keyframes slideIn {
        from {
            opacity: 0;
            transform: translateX(100%);
        }
        to {
            opacity: 1;
            transform: translateX(0);
        }
    }
    
    @keyframes slideOut {
        from {
            opacity: 1;
            transform: translateX(0);
        }
        to {
            opacity: 0;
            transform: translateX(100%);
        }
    }
    
    .message {
        padding: 1rem;
        border-radius: 8px;
        margin-bottom: 1rem;
        display: flex;
        align-items: center;
        gap: 0.5rem;
    }
    
    .message.success {
        background: rgba(16, 185, 129, 0.1);
        color: #10b981;
        border: 1px solid rgba(16, 185, 129, 0.2);
    }
    
    .message.error {
        background: rgba(239, 68, 68, 0.1);
        color: #ef4444;
        border: 1px solid rgba(239, 68, 68, 0.2);
    }
    
    .message.info {
        background: rgba(59, 130, 246, 0.1);
        color: #3b82f6;
        border: 1px solid rgba(59, 130, 246, 0.2);
    }
`;
document.head.appendChild(style);