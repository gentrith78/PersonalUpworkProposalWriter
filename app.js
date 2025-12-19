// ============================
// CONFIGURATION
// ============================
const N8N_WEBHOOK_URL = "https://n8n.byteace.dev/webhook/51cbd3ff-e06d-4140-94fa-46fb7b6dd3dc";
const N8N_REVISION_WEBHOOK_URL = "PASTE_REVISION_WEBHOOK_URL_HERE"; // optional, can be empty

// ============================
// GLOBAL STATE
// ============================
let currentResponseData = null;

// ============================
// INITIALIZATION
// ============================
document.addEventListener('DOMContentLoaded', () => {
    const form = document.getElementById('proposalForm');
    form.addEventListener('submit', handleFormSubmit);

    // Enable/disable regenerate button based on revision webhook URL
    const revisionTextarea = document.getElementById('revisionInstructions');
    const regenerateBtn = document.getElementById('regenerateBtn');
    
    if (!N8N_REVISION_WEBHOOK_URL || N8N_REVISION_WEBHOOK_URL.trim() === '' || N8N_REVISION_WEBHOOK_URL === "PASTE_REVISION_WEBHOOK_URL_HERE") {
        regenerateBtn.disabled = true;
        regenerateBtn.title = "Revision webhook URL not configured";
    } else {
        revisionTextarea.addEventListener('input', () => {
            regenerateBtn.disabled = !revisionTextarea.value.trim();
        });
    }
});

// ============================
// FORM SUBMISSION
// ============================
async function handleFormSubmit(e) {
    e.preventDefault();
    
    const generateBtn = document.getElementById('generateBtn');
    const generateBtnText = document.getElementById('generateBtnText');
    const generateBtnLoader = document.getElementById('generateBtnLoader');
    const errorBox = document.getElementById('errorBox');
    
    // Validate webhook URL
    if (!N8N_WEBHOOK_URL || N8N_WEBHOOK_URL === "PASTE_YOUR_N8N_WEBHOOK_URL_HERE") {
        showError("Please configure N8N_WEBHOOK_URL in app.js");
        return;
    }
    
    // Show loading state
    generateBtn.disabled = true;
    generateBtnText.style.display = 'none';
    generateBtnLoader.style.display = 'inline-block';
    errorBox.style.display = 'none';
    
    // Show loading overlay
    const loadingOverlay = document.getElementById('loadingOverlay');
    const loadingTitle = document.getElementById('loadingTitle');
    const loadingStatus = document.getElementById('loadingStatus');
    const elapsedTime = document.getElementById('elapsedTime');
    loadingTitle.textContent = 'Generating Proposal...';
    loadingStatus.textContent = 'This may take 2-3 minutes. Please wait...';
    loadingOverlay.style.display = 'flex';
    
    // Start elapsed time counter
    const startTime = Date.now();
    let elapsedInterval = setInterval(() => {
        const elapsed = Math.floor((Date.now() - startTime) / 1000);
        const minutes = Math.floor(elapsed / 60);
        const seconds = elapsed % 60;
        elapsedTime.textContent = `Elapsed time: ${minutes}m ${seconds}s`;
        
        // Update status message periodically
        if (elapsed > 60) {
            loadingStatus.textContent = 'Still processing... This may take a few more minutes.';
        } else if (elapsed > 30) {
            loadingStatus.textContent = 'Processing your proposal... Please continue waiting.';
        }
    }, 1000);
    
    // Collect form data
    const jobTitle = document.getElementById('jobTitle').value.trim();
    const jobDescription = document.getElementById('jobDescription').value.trim();
    const userInstructions = document.getElementById('userInstructions').value.trim();
    const isInvite = document.getElementById('isInvite').value;
    const questionsText = document.getElementById('questions').value.trim();
    
    // Build payload
    const payload = {
        "Job Title": jobTitle,
        "Job Description": jobDescription,
        "User Instructions": userInstructions || "",
        "Is Invite": isInvite,
        "Questions": questionsText || "",
        "submittedAt": new Date().toISOString(),
        "formMode": "production"
    };
    
    // Create AbortController with 10 minute timeout (very generous)
    const controller = new AbortController();
    const timeoutId = setTimeout(() => {
        controller.abort();
    }, 10 * 60 * 1000); // 10 minutes
    
    try {
        const response = await fetch(N8N_WEBHOOK_URL, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
            },
            body: JSON.stringify(payload),
            signal: controller.signal
        });
        
        clearTimeout(timeoutId);
        clearInterval(elapsedInterval);
        
        if (!response.ok) {
            throw new Error(`HTTP error! status: ${response.status}`);
        }
        
        const data = await response.json();
        currentResponseData = data;
        renderResults(data);
        
        // Hide loading overlay
        loadingOverlay.style.display = 'none';
        
    } catch (error) {
        clearTimeout(timeoutId);
        clearInterval(elapsedInterval);
        loadingOverlay.style.display = 'none';
        
        if (error.name === 'AbortError') {
            showError('Request timed out after 10 minutes. Please try again.');
        } else {
            showError(`Error generating proposal: ${error.message}`);
        }
        console.error('Error:', error);
    } finally {
        // Reset loading state
        generateBtn.disabled = false;
        generateBtnText.style.display = 'inline';
        generateBtnLoader.style.display = 'none';
    }
}

// ============================
// ERROR HANDLING
// ============================
function showError(message) {
    const errorBox = document.getElementById('errorBox');
    errorBox.textContent = message;
    errorBox.style.display = 'block';
}

// ============================
// RESPONSE PARSING & RENDERING
// ============================
function renderResults(data) {
    // Handle both array and single object responses
    const response = Array.isArray(data) ? data[0] : data;
    
    // Hide all containers first
    hideAllContainers();
    
    // Show results section
    document.getElementById('resultsSection').style.display = 'block';
    
    // Parse response (single object with all fields at root level)
    const proposalCopy = response.proposal_copy || null;
    const proposalHtml = response.proposal_html || null;
    const hooks = (response.hooks && Array.isArray(response.hooks)) ? response.hooks : null;
    const categorization = response;
    let qaItems = [];
    const experiences = [];
    const portfolios = [];
    const services = [];
    
    // Q&A - check for 'questions' field
    if (response.questions && Array.isArray(response.questions)) {
        qaItems = response.questions;
    } else if (response.qa && Array.isArray(response.qa)) {
        qaItems = response.qa;
    } else if (response.answers && Array.isArray(response.answers)) {
        qaItems = response.answers;
    }
    
    // Experience
    if (response.experience) {
        try {
            const exp = typeof response.experience === 'string' ? JSON.parse(response.experience) : response.experience;
            experiences.push(exp);
        } catch (e) {
            console.error('Error parsing experience:', e);
        }
    }
    
    // Portfolio
    if (response.portfolio) {
        try {
            const port = typeof response.portfolio === 'string' ? JSON.parse(response.portfolio) : response.portfolio;
            portfolios.push(port);
        } catch (e) {
            console.error('Error parsing portfolio:', e);
        }
    }
    
    // Service
    if (response.service) {
        try {
            const serv = typeof response.service === 'string' ? JSON.parse(response.service) : response.service;
            services.push(serv);
        } catch (e) {
            console.error('Error parsing service:', e);
        }
    }
    
    // Render each section
    if (proposalCopy || proposalHtml) {
        renderProposal(proposalCopy, proposalHtml);
    }
    
    if (qaItems.length > 0) {
        renderQA(qaItems);
    }
    
    if (hooks && hooks.length > 0) {
        renderHooks(hooks);
    }
    
    if (Object.keys(categorization).length > 0) {
        renderCategorization(categorization);
    }
    
    if (experiences.length > 0) {
        renderExperiences(experiences);
    }
    
    if (portfolios.length > 0) {
        renderPortfolios(portfolios);
    }
    
    if (services.length > 0) {
        renderServices(services);
    }
    
    // Scroll to results
    document.getElementById('resultsSection').scrollIntoView({ behavior: 'smooth', block: 'start' });
}

function hideAllContainers() {
    document.getElementById('proposalContainer').style.display = 'none';
    document.getElementById('qaContainer').style.display = 'none';
    document.getElementById('hooksContainer').style.display = 'none';
    document.getElementById('categorizationContainer').style.display = 'none';
    document.getElementById('experiencesContainer').style.display = 'none';
    document.getElementById('portfoliosContainer').style.display = 'none';
    document.getElementById('servicesContainer').style.display = 'none';
}

// ============================
// RENDERING FUNCTIONS
// ============================
function renderProposal(copy, html) {
    const container = document.getElementById('proposalContainer');
    const htmlContainer = document.getElementById('proposalHtmlContainer');
    const copyTextarea = document.getElementById('proposalCopy');
    
    // Store for copy functions
    window.proposalCopy = copy || '';
    window.proposalHtml = html || '';
    
    // Render HTML (sanitized)
    if (html) {
        htmlContainer.innerHTML = sanitizeHtml(html);
    } else {
        htmlContainer.innerHTML = '<p>No HTML version available</p>';
    }
    
    // Render copy text
    copyTextarea.value = copy || 'No text version available';
    
    container.style.display = 'block';
}

function renderQA(qaItems) {
    const container = document.getElementById('qaContainer');
    const list = document.getElementById('qaList');
    
    // Store for copy function
    window.qaItems = qaItems;
    
    list.innerHTML = '';
    qaItems.forEach((item, index) => {
        const qaDiv = document.createElement('div');
        qaDiv.className = 'qa-item';
        
        const questionDiv = document.createElement('div');
        questionDiv.className = 'question';
        questionDiv.textContent = `Q${index + 1}: ${item.question || ''}`;
        
        const answerDiv = document.createElement('div');
        answerDiv.className = 'answer';
        answerDiv.textContent = `A${index + 1}: ${item.answer || ''}`;
        
        const copyBtn = document.createElement('button');
        copyBtn.className = 'btn btn-secondary btn-small';
        copyBtn.textContent = 'Copy Answer';
        copyBtn.onclick = () => copySingleQA(item, index + 1);
        
        qaDiv.appendChild(questionDiv);
        qaDiv.appendChild(answerDiv);
        qaDiv.appendChild(copyBtn);
        
        list.appendChild(qaDiv);
    });
    
    container.style.display = 'block';
}

function renderHooks(hooks) {
    const container = document.getElementById('hooksContainer');
    const list = document.getElementById('hooksList');
    
    // Store for copy function
    window.hooks = hooks;
    
    list.innerHTML = '';
    hooks.forEach(hook => {
        const li = document.createElement('li');
        li.textContent = hook;
        list.appendChild(li);
    });
    
    container.style.display = 'block';
}

function renderCategorization(data) {
    const container = document.getElementById('categorizationContainer');
    const content = document.getElementById('categorizationContent');
    
    content.innerHTML = '';
    
    const fields = [
        { key: 'jobpost_title', label: 'Job Title' },
        { key: 'jobpost_description', label: 'Job Description' },
        { key: 'user_instructions', label: 'User Instructions' },
        { key: 'engagement_type', label: 'Engagement Type' },
        { key: 'project_types', label: 'Project Types' },
        { key: 'complexity', label: 'Complexity' },
        { key: 'urgency', label: 'Urgency' },
        { key: 'tools', label: 'Tools' },
        { key: 'key_deliverables', label: 'Key Deliverables' }
    ];
    
    fields.forEach(field => {
        if (data[field.key]) {
            const div = document.createElement('div');
            div.className = 'categorization-item';
            
            let value = data[field.key];
            if (Array.isArray(value)) {
                value = value.join(', ');
            }
            
            div.innerHTML = `<strong>${field.label}:</strong> ${escapeHtml(String(value))}`;
            content.appendChild(div);
        }
    });
    
    container.style.display = 'block';
}

function renderExperiences(experiences) {
    const container = document.getElementById('experiencesContainer');
    const list = document.getElementById('experiencesList');
    
    list.innerHTML = '';
    experiences.forEach((exp, index) => {
        const card = createItemCard(exp, 'experience');
        const copyBtn = document.createElement('button');
        copyBtn.className = 'btn btn-secondary';
        copyBtn.textContent = 'Copy JSON';
        copyBtn.onclick = () => copyJson(exp, `Experience ${index + 1}`);
        card.appendChild(copyBtn);
        list.appendChild(card);
    });
    
    container.style.display = 'block';
}

function renderPortfolios(portfolios) {
    const container = document.getElementById('portfoliosContainer');
    const list = document.getElementById('portfoliosList');
    
    list.innerHTML = '';
    portfolios.forEach((port, index) => {
        const card = createItemCard(port, 'portfolio');
        const copyBtn = document.createElement('button');
        copyBtn.className = 'btn btn-secondary';
        copyBtn.textContent = 'Copy JSON';
        copyBtn.onclick = () => copyJson(port, `Portfolio ${index + 1}`);
        card.appendChild(copyBtn);
        list.appendChild(card);
    });
    
    container.style.display = 'block';
}

function renderServices(services) {
    const container = document.getElementById('servicesContainer');
    const list = document.getElementById('servicesList');
    
    list.innerHTML = '';
    services.forEach((serv, index) => {
        const card = createItemCard(serv, 'service');
        const copyBtn = document.createElement('button');
        copyBtn.className = 'btn btn-secondary';
        copyBtn.textContent = 'Copy JSON';
        copyBtn.onclick = () => copyJson(serv, `Service ${index + 1}`);
        card.appendChild(copyBtn);
        list.appendChild(card);
    });
    
    container.style.display = 'block';
}

function createItemCard(item, type) {
    const card = document.createElement('div');
    card.className = `${type}-card`;
    
    // Handle different field name patterns based on type
    let title, summary, tools;
    
    if (type === 'experience') {
        title = item.experience_title || item.title || 'Untitled';
        summary = item.experience_description || item.description || '';
        tools = item.experience_tools || item.experience_skills || item.tools || [];
    } else if (type === 'portfolio') {
        title = item.portfolio_title || item.protfolio_title || item.title || 'Untitled'; // Handle typo
        summary = item.portfolio_description || item.portfolio_short_summary || item.description || '';
        tools = item.portfolio_tools || item.portfolio_skills || item.tools || [];
    } else if (type === 'service') {
        title = item.service_title || item.title || 'Untitled';
        summary = item.service_description || item.description || '';
        tools = item.service_tools || item.service_skills || item.tools || [];
    } else {
        title = item.title || item.name || 'Untitled';
        summary = item.summary || item.description || '';
        tools = item.tools || item.skills || [];
    }
    
    let html = `<h3>${escapeHtml(title)}</h3>`;
    if (summary) {
        html += `<p>${escapeHtml(summary)}</p>`;
    }
    
    if (tools.length > 0) {
        const toolsArray = Array.isArray(tools) ? tools : [tools];
        html += '<div class="tools">';
        toolsArray.forEach(tool => {
            html += `<span class="tool-tag">${escapeHtml(String(tool))}</span>`;
        });
        html += '</div>';
    }
    
    card.innerHTML = html;
    return card;
}

// ============================
// COPY FUNCTIONS
// ============================
function copyProposalText() {
    if (window.proposalCopy) {
        copyToClipboard(window.proposalCopy);
        showToast('Proposal text copied to clipboard!');
    }
}

function copyProposalHtml() {
    if (window.proposalHtml) {
        copyToClipboard(window.proposalHtml);
        showToast('Proposal HTML copied to clipboard!');
    }
}

function copyAllAnswers() {
    if (window.qaItems && window.qaItems.length > 0) {
        let text = '';
        window.qaItems.forEach((item, index) => {
            text += `Q${index + 1}: ${item.question || ''}\n`;
            text += `A${index + 1}: ${item.answer || ''}\n\n`;
        });
        copyToClipboard(text.trim());
        showToast('All answers copied to clipboard!');
    }
}

function copySingleQA(item, index) {
    const text = item.answer || '';
    copyToClipboard(text);
    showToast(`Answer ${index} copied to clipboard!`);
}

function copyHooks() {
    if (window.hooks && window.hooks.length > 0) {
        copyToClipboard(window.hooks.join('\n'));
        showToast('Hooks copied to clipboard!');
    }
}

function copyJson(obj, label) {
    try {
        const json = JSON.stringify(obj, null, 2);
        copyToClipboard(json);
        showToast(`${label} JSON copied to clipboard!`);
    } catch (e) {
        showToast('Error copying JSON');
    }
}

function copyToClipboard(text) {
    const textarea = document.createElement('textarea');
    textarea.value = text;
    textarea.style.position = 'fixed';
    textarea.style.opacity = '0';
    document.body.appendChild(textarea);
    textarea.select();
    document.execCommand('copy');
    document.body.removeChild(textarea);
}

function showToast(message) {
    // Simple toast notification
    const toast = document.createElement('div');
    toast.style.cssText = `
        position: fixed;
        bottom: 20px;
        right: 20px;
        background: #333;
        color: white;
        padding: 12px 24px;
        border-radius: 6px;
        box-shadow: 0 4px 12px rgba(0,0,0,0.3);
        z-index: 10000;
        animation: slideIn 0.3s ease;
    `;
    toast.textContent = message;
    document.body.appendChild(toast);
    
    setTimeout(() => {
        toast.style.animation = 'slideOut 0.3s ease';
        setTimeout(() => document.body.removeChild(toast), 300);
    }, 2000);
}

// Add toast animations
const style = document.createElement('style');
style.textContent = `
    @keyframes slideIn {
        from { transform: translateX(100%); opacity: 0; }
        to { transform: translateX(0); opacity: 1; }
    }
    @keyframes slideOut {
        from { transform: translateX(0); opacity: 1; }
        to { transform: translateX(100%); opacity: 0; }
    }
`;
document.head.appendChild(style);

// ============================
// REVISION HANDLING
// ============================
async function handleRegenerate() {
    const revisionInstructions = document.getElementById('revisionInstructions').value.trim();
    
    if (!revisionInstructions) {
        showToast('Please enter revision instructions');
        return;
    }
    
    if (!N8N_REVISION_WEBHOOK_URL || N8N_REVISION_WEBHOOK_URL.trim() === '' || N8N_REVISION_WEBHOOK_URL === "PASTE_REVISION_WEBHOOK_URL_HERE") {
        showToast('Revision webhook URL not configured');
        return;
    }
    
    const regenerateBtn = document.getElementById('regenerateBtn');
    regenerateBtn.disabled = true;
    regenerateBtn.textContent = 'Regenerating...';
    
    // Show loading overlay
    const loadingOverlay = document.getElementById('loadingOverlay');
    const loadingTitle = document.getElementById('loadingTitle');
    const loadingStatus = document.getElementById('loadingStatus');
    const elapsedTime = document.getElementById('elapsedTime');
    loadingTitle.textContent = 'Regenerating Proposal...';
    loadingStatus.textContent = 'Regenerating proposal with revisions... This may take 2-3 minutes.';
    loadingOverlay.style.display = 'flex';
    
    // Start elapsed time counter
    const startTime = Date.now();
    let elapsedInterval = setInterval(() => {
        const elapsed = Math.floor((Date.now() - startTime) / 1000);
        const minutes = Math.floor(elapsed / 60);
        const seconds = elapsed % 60;
        elapsedTime.textContent = `Elapsed time: ${minutes}m ${seconds}s`;
        
        // Update status message periodically
        if (elapsed > 60) {
            loadingStatus.textContent = 'Still processing revisions... This may take a few more minutes.';
        } else if (elapsed > 30) {
            loadingStatus.textContent = 'Processing your revised proposal... Please continue waiting.';
        }
    }, 1000);
    
    // Create AbortController with 10 minute timeout
    const controller = new AbortController();
    const timeoutId = setTimeout(() => {
        controller.abort();
    }, 10 * 60 * 1000); // 10 minutes
    
    try {
        const payload = {
            original_response: currentResponseData,
            revision_instructions: revisionInstructions,
            submittedAt: new Date().toISOString(),
            formMode: "production"
        };
        
        const response = await fetch(N8N_REVISION_WEBHOOK_URL, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
            },
            body: JSON.stringify(payload),
            signal: controller.signal
        });
        
        clearTimeout(timeoutId);
        clearInterval(elapsedInterval);
        
        if (!response.ok) {
            throw new Error(`HTTP error! status: ${response.status}`);
        }
        
        const data = await response.json();
        currentResponseData = data;
        renderResults(data);
        
        // Hide loading overlay
        loadingOverlay.style.display = 'none';
        
        showToast('Proposal regenerated successfully!');
        
    } catch (error) {
        clearTimeout(timeoutId);
        clearInterval(elapsedInterval);
        loadingOverlay.style.display = 'none';
        
        if (error.name === 'AbortError') {
            showError('Request timed out after 10 minutes. Please try again.');
        } else {
            showError(`Error regenerating proposal: ${error.message}`);
        }
        console.error('Error:', error);
    } finally {
        regenerateBtn.disabled = false;
        regenerateBtn.textContent = 'Regenerate with Revisions';
    }
}

// ============================
// UTILITY FUNCTIONS
// ============================
function sanitizeHtml(html) {
    // Create a temporary div to parse HTML
    const temp = document.createElement('div');
    temp.innerHTML = html;
    
    // Remove script tags and inline event handlers
    const scripts = temp.querySelectorAll('script');
    scripts.forEach(script => script.remove());
    
    // Remove event handlers from all elements
    const allElements = temp.querySelectorAll('*');
    allElements.forEach(el => {
        Array.from(el.attributes).forEach(attr => {
            if (attr.name.startsWith('on')) {
                el.removeAttribute(attr.name);
            }
        });
    });
    
    return temp.innerHTML;
}

function escapeHtml(text) {
    const div = document.createElement('div');
    div.textContent = text;
    return div.innerHTML;
}

